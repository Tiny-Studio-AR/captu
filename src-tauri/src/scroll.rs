use std::sync::atomic::Ordering;
use std::thread;
use std::time::Duration;

use image::{GenericImage, RgbaImage};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use xcap::Monitor;

use crate::state::AppState;
use crate::{capture, output};

const MAX_HEIGHT: u32 = 30_000;
const SETTLE: Duration = Duration::from_millis(380);

#[cfg(windows)]
fn scroll_at(x: i32, y: i32, notches: i32) {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        INPUT, INPUT_0, INPUT_MOUSE, MOUSEEVENTF_WHEEL, MOUSEINPUT, SendInput,
    };
    use windows::Win32::UI::WindowsAndMessaging::SetCursorPos;
    unsafe {
        let _ = SetCursorPos(x, y);
        let input = INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT {
                    mouseData: (-120 * notches) as u32,
                    dwFlags: MOUSEEVENTF_WHEEL,
                    ..Default::default()
                },
            },
        };
        SendInput(&[input], std::mem::size_of::<INPUT>() as i32);
    }
}

#[cfg(not(windows))]
fn scroll_at(_x: i32, _y: i32, _notches: i32) {}

fn row_diff(a: &RgbaImage, ay: u32, b: &RgbaImage, by: u32) -> u64 {
    let width = a.width().min(b.width());
    let mut total = 0u64;
    let mut x = 0;
    while x < width {
        let p = a.get_pixel(x, ay).0;
        let q = b.get_pixel(x, by).0;
        total += (p[0].abs_diff(q[0]) as u64)
            + (p[1].abs_diff(q[1]) as u64)
            + (p[2].abs_diff(q[2]) as u64);
        x += 3;
    }
    total
}

/// Cuántos píxeles se desplazó el contenido entre dos cuadros. None si no hay coincidencia confiable.
pub fn find_shift(prev: &RgbaImage, next: &RgbaImage) -> Option<u32> {
    let height = prev.height().min(next.height());
    if height < 40 {
        return None;
    }
    let band = (height / 6).clamp(16, 64);
    let start = height * 3 / 5;
    if start + band >= height {
        return None;
    }
    let mut best: Option<(u32, u64)> = None;
    for y in 0..=start {
        let mut score = 0u64;
        for r in 0..band {
            score += row_diff(prev, start + r, next, y + r);
            if best.is_some_and(|(_, b)| score >= b) {
                break;
            }
        }
        if best.is_none_or(|(_, b)| score < b) {
            best = Some((y, score));
        }
    }
    let (y, score) = best?;
    let samples = (band as u64) * (prev.width() as u64 / 3).max(1) * 3;
    (score / samples <= 6).then_some(start - y)
}

fn append(result: &mut RgbaImage, next: &RgbaImage, shift: u32) {
    let height = next.height();
    let fresh = shift.min(height);
    let old_height = result.height();
    let mut grown = RgbaImage::new(result.width(), old_height + fresh);
    let _ = grown.copy_from(result, 0, 0);
    let view = image::imageops::crop_imm(next, 0, height - fresh, next.width(), fresh).to_image();
    let _ = grown.copy_from(&view, 0, old_height);
    *result = grown;
}

fn open_hud(app: &AppHandle, x: i32, y: i32, width: u32, height: u32, mon_height: i32, scale: f64) {
    let hud_w = 300.0;
    let hud_h = 48.0;
    let above = y as f64 - (hud_h + 12.0) * scale;
    let hud_y = if above > 0.0 {
        above as i32
    } else if (y + height as i32) as f64 + (hud_h + 12.0) * scale < mon_height as f64 {
        y + height as i32 + (12.0 * scale) as i32
    } else {
        y + (12.0 * scale) as i32
    };
    let hud_x = x + width as i32 / 2 - (hud_w * scale / 2.0) as i32;
    if let Ok(window) = WebviewWindowBuilder::new(
        app,
        "scroll-hud",
        WebviewUrl::App("index.html?view=scroll".into()),
    )
    .title("Captu")
    .decorations(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(false)
    .focused(false)
    .visible(false)
    .inner_size(hud_w, hud_h)
    .build()
    {
        let _ = window.set_position(PhysicalPosition::new(hud_x, hud_y));
        let _ = window.show();
    }
}

pub fn stop(app: &AppHandle) {
    app.state::<AppState>()
        .scroll_stop
        .store(true, Ordering::SeqCst);
}

pub fn start(
    app: AppHandle,
    monitor: usize,
    left: u32,
    top: u32,
    width: u32,
    height: u32,
) -> Result<(), String> {
    let (origin, scale) = {
        let state = app.state::<AppState>();
        let frames = state.frames.lock().unwrap();
        let frame = frames.get(monitor).ok_or("No se encontró el monitor")?;
        ((frame.x, frame.y), frame.scale)
    };
    let find_screen = move || {
        Monitor::all()
            .ok()?
            .into_iter()
            .find(|m| m.x().ok() == Some(origin.0) && m.y().ok() == Some(origin.1))
    };
    let screen = find_screen().ok_or("No se encontró el monitor")?;
    let mon_height = screen.height().unwrap_or(0) as i32 + origin.1;
    drop(screen);

    capture::end(&app);
    let state = app.state::<AppState>();
    state.scroll_stop.store(false, Ordering::SeqCst);

    let stopper = app.clone();
    let _ = app
        .global_shortcut()
        .on_shortcut("Escape", move |_, _, event| {
            if event.state == ShortcutState::Pressed {
                stop(&stopper);
            }
        });

    let abs_x = origin.0 + left as i32;
    let abs_y = origin.1 + top as i32;
    open_hud(&app, abs_x, abs_y, width, height, mon_height, scale as f64);

    let center = (abs_x + width as i32 / 2, abs_y + height as i32 / 2);
    let notches = if height as f32 / scale > 420.0 { 2 } else { 1 };

    thread::spawn(move || {
        thread::sleep(Duration::from_millis(250));
        let Some(screen) = find_screen() else {
            finish(&app, None);
            return;
        };
        let grab = || screen.capture_region(left, top, width, height).ok();
        let Some(mut prev) = grab() else {
            finish(&app, None);
            return;
        };
        let mut result = prev.clone();
        let mut still = 0;
        let state = app.state::<AppState>();
        while !state.scroll_stop.load(Ordering::SeqCst) && result.height() < MAX_HEIGHT {
            scroll_at(center.0, center.1, notches);
            thread::sleep(SETTLE);
            let Some(next) = grab() else { break };
            match find_shift(&prev, &next) {
                Some(0) | None => {
                    still += 1;
                    if still >= 2 {
                        break;
                    }
                }
                Some(shift) => {
                    still = 0;
                    append(&mut result, &next, shift);
                    let _ = app.emit_to("scroll-hud", "scroll-progress", result.height());
                }
            }
            prev = next;
        }
        finish(&app, Some(result));
    });
    Ok(())
}

fn finish(app: &AppHandle, result: Option<RgbaImage>) {
    let _ = app.global_shortcut().unregister("Escape");
    if let Some(window) = app.get_webview_window("scroll-hud") {
        let _ = window.destroy();
    }
    if let Some(image) = result {
        let _ = output::copy_image(app, &image);
        output::shutter(app);
        let height = image.height().to_string();
        output::stash_capture(app, image);
        output::toast(app, "scrolled", Some(height), None);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    fn page(offset: u32, height: u32) -> RgbaImage {
        RgbaImage::from_fn(200, height, |x, y| {
            let v = (((y + offset) * 37 + x * 11) % 251) as u8;
            Rgba([v, v.wrapping_mul(3), v.wrapping_add(90), 255])
        })
    }

    #[test]
    fn detects_scroll_offset() {
        let a = page(0, 400);
        let b = page(120, 400);
        assert_eq!(find_shift(&a, &b), Some(120));
    }

    #[test]
    fn detects_no_movement() {
        let a = page(0, 400);
        assert_eq!(find_shift(&a, &a.clone()), Some(0));
    }

    #[test]
    fn appends_only_new_rows() {
        let mut result = page(0, 400);
        append(&mut result, &page(120, 400), 120);
        assert_eq!(result.height(), 520);
        assert_eq!(result.get_pixel(5, 450), page(0, 520).get_pixel(5, 450));
    }
}
