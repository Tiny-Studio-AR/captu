//! Grabación de una zona de la pantalla a GIF: cuadros a ritmo fijo en segundo plano, un panelito
//! con el tiempo y el botón para detener, y al final el GIF se guarda en la carpeta de capturas.

use std::fs::File;
use std::io::BufWriter;
use std::sync::atomic::Ordering;
use std::thread;
use std::time::{Duration, Instant};

use image::codecs::gif::{GifEncoder, Repeat};
use image::imageops::FilterType;
use image::{Delay, Frame, RgbaImage};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use xcap::Monitor;

use crate::state::AppState;
use crate::{capture, output};

const FPS: u64 = 10;
const MAX_SECONDS: u64 = 30;
/// Ancho máximo del GIF: más grande pesa mucho y casi nadie lo nota en un chat o un ticket.
const MAX_WIDTH: u32 = 960;

pub const HUD: &str = "record-hud";

/// Tamaño final de cada cuadro: igual a la zona, o achicado a MAX_WIDTH manteniendo la proporción.
pub fn output_size(width: u32, height: u32) -> (u32, u32) {
    if width <= MAX_WIDTH {
        return (width.max(1), height.max(1));
    }
    let h = (height as u64 * MAX_WIDTH as u64 / width as u64).max(1) as u32;
    (MAX_WIDTH, h)
}

fn open_hud(app: &AppHandle, x: i32, y: i32, width: u32, height: u32, mon_bottom: i32, scale: f64) {
    let (hud_w, hud_h) = (300.0, 48.0);
    let above = y as f64 - (hud_h + 12.0) * scale;
    let hud_y = if above > 0.0 {
        above as i32
    } else if (y + height as i32) as f64 + (hud_h + 12.0) * scale < mon_bottom as f64 {
        y + height as i32 + (12.0 * scale) as i32
    } else {
        y + (12.0 * scale) as i32
    };
    let hud_x = x + width as i32 / 2 - (hud_w * scale / 2.0) as i32;
    if let Ok(window) =
        WebviewWindowBuilder::new(app, HUD, WebviewUrl::App("index.html?view=record".into()))
            .title("Captu")
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .focused(false)
            .visible(false)
            .content_protected(true)
            .inner_size(hud_w, hud_h)
            .build()
    {
        let _ = window.set_position(PhysicalPosition::new(hud_x, hud_y));
        let _ = window.show();
    }
}

pub fn stop(app: &AppHandle) {
    app.state::<AppState>()
        .record_stop
        .store(true, Ordering::SeqCst);
}

pub fn start(
    app: AppHandle,
    monitor: usize,
    left: u32,
    top: u32,
    width: u32,
    height: u32,
    title: Option<String>,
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
    let mon_bottom = screen.height().unwrap_or(0) as i32 + origin.1;
    drop(screen);

    capture::end(&app);
    app.state::<AppState>()
        .record_stop
        .store(false, Ordering::SeqCst);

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
    open_hud(&app, abs_x, abs_y, width, height, mon_bottom, scale as f64);

    thread::spawn(move || {
        thread::sleep(Duration::from_millis(250));
        let Some(screen) = find_screen() else {
            finish(&app, Vec::new(), title);
            return;
        };
        let (out_w, out_h) = output_size(width, height);
        let interval = Duration::from_millis(1000 / FPS);
        let started = Instant::now();
        let mut frames: Vec<(RgbaImage, Duration)> = Vec::new();
        let state = app.state::<AppState>();
        let mut last_second = u64::MAX;
        while !state.record_stop.load(Ordering::SeqCst)
            && started.elapsed() < Duration::from_secs(MAX_SECONDS)
        {
            let tick = Instant::now();
            if let Ok(image) = screen.capture_region(left, top, width, height) {
                let image = if (out_w, out_h) == (width, height) {
                    image
                } else {
                    image::imageops::resize(&image, out_w, out_h, FilterType::Triangle)
                };
                frames.push((image, tick.duration_since(started)));
            }
            let seconds = started.elapsed().as_secs();
            if seconds != last_second {
                last_second = seconds;
                let _ = app.emit_to(HUD, "record-progress", seconds);
            }
            if let Some(rest) = interval.checked_sub(tick.elapsed()) {
                thread::sleep(rest);
            }
        }
        let _ = app.emit_to(HUD, "record-encoding", ());
        finish(&app, frames, title);
    });
    Ok(())
}

/// Cuánto dura cada cuadro, en milisegundos, según cuándo se tomó el siguiente.
pub fn frame_delays(stamps: &[Duration]) -> Vec<u32> {
    stamps
        .iter()
        .enumerate()
        .map(|(i, at)| match stamps.get(i + 1) {
            Some(next) => next.saturating_sub(*at).as_millis().clamp(20, 1000) as u32,
            None => (1000 / FPS) as u32,
        })
        .collect()
}

fn encode(path: &std::path::Path, frames: Vec<(RgbaImage, Duration)>) -> Result<(), String> {
    let stamps: Vec<Duration> = frames.iter().map(|(_, at)| *at).collect();
    let delays = frame_delays(&stamps);
    let file = File::create(path).map_err(|e| e.to_string())?;
    let mut encoder = GifEncoder::new_with_speed(BufWriter::new(file), 10);
    encoder
        .set_repeat(Repeat::Infinite)
        .map_err(|e| e.to_string())?;
    let gif_frames = frames
        .into_iter()
        .zip(delays)
        .map(|((image, _), ms)| Frame::from_parts(image, 0, 0, Delay::from_numer_denom_ms(ms, 1)));
    encoder.encode_frames(gif_frames).map_err(|e| e.to_string())
}

fn finish(app: &AppHandle, frames: Vec<(RgbaImage, Duration)>, title: Option<String>) {
    let _ = app.global_shortcut().unregister("Escape");
    let saved = if frames.is_empty() {
        None
    } else {
        output::new_file_path(app, title.as_deref(), "gif")
            .and_then(|path| encode(&path, frames).map(|_| path))
            .ok()
    };
    if let Some(window) = app.get_webview_window(HUD) {
        let _ = window.destroy();
    }
    if let Some(path) = saved {
        output::shutter(app);
        output::toast(app, "gif", Some(path.display().to_string()), None);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_small_areas_and_shrinks_wide_ones() {
        assert_eq!(output_size(640, 360), (640, 360));
        assert_eq!(output_size(1920, 1080), (960, 540));
        assert_eq!(output_size(0, 0), (1, 1));
    }

    #[test]
    fn each_frame_lasts_until_the_next_one() {
        let stamps = [0, 100, 230, 330].map(Duration::from_millis);
        assert_eq!(frame_delays(&stamps), vec![100, 130, 100, 100]);
    }
}
