use std::sync::atomic::Ordering;

use image::RgbaImage;
use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Runtime, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};
use xcap::{Monitor, Window};

use crate::state::{AppState, CaptureMode, Frame, WindowRect};

pub const OVERLAY_PREFIX: &str = "overlay-";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlaySession {
    pub session: u32,
    pub mode: CaptureMode,
    pub monitor: usize,
    pub width: u32,
    pub height: u32,
    pub scale: f32,
    pub windows: Vec<WindowRect>,
}

fn overlay_label(index: usize) -> String {
    format!("{OVERLAY_PREFIX}{index}")
}

fn visible_windows() -> Vec<(i32, i32, u32, u32, String)> {
    Window::all()
        .unwrap_or_default()
        .into_iter()
        .filter(|w| !w.is_minimized().unwrap_or(true))
        .filter_map(|w| {
            let (width, height) = (w.width().ok()?, w.height().ok()?);
            if width < 40 || height < 40 {
                return None;
            }
            Some((
                w.x().ok()?,
                w.y().ok()?,
                width,
                height,
                w.title().unwrap_or_default(),
            ))
        })
        .collect()
}

/// Recorta los rectángulos de ventana al monitor y los pasa a coordenadas locales.
fn windows_on_monitor(
    windows: &[(i32, i32, u32, u32, String)],
    mx: i32,
    my: i32,
    mw: u32,
    mh: u32,
) -> Vec<WindowRect> {
    windows
        .iter()
        .filter_map(|(x, y, w, h, title)| {
            let left = (*x).max(mx);
            let top = (*y).max(my);
            let right = (x + *w as i32).min(mx + mw as i32);
            let bottom = (y + *h as i32).min(my + mh as i32);
            (right - left > 20 && bottom - top > 20).then(|| WindowRect {
                x: left - mx,
                y: top - my,
                width: (right - left) as u32,
                height: (bottom - top) as u32,
                title: title.clone(),
            })
        })
        .collect()
}

pub fn grab_frames() -> Result<Vec<Frame>, String> {
    let monitors = Monitor::all().map_err(|e| e.to_string())?;
    let windows = visible_windows();
    monitors
        .iter()
        .map(|m| {
            let image = m.capture_image().map_err(|e| e.to_string())?;
            let x = m.x().unwrap_or(0);
            let y = m.y().unwrap_or(0);
            let scale = m.scale_factor().unwrap_or(1.0);
            let windows = windows_on_monitor(&windows, x, y, image.width(), image.height());
            Ok(Frame {
                image,
                x,
                y,
                scale,
                windows,
            })
        })
        .collect()
}

fn build_overlay<R: Runtime>(app: &AppHandle<R>, index: usize) -> tauri::Result<WebviewWindow<R>> {
    WebviewWindowBuilder::new(
        app,
        overlay_label(index),
        WebviewUrl::App("index.html?view=overlay".into()),
    )
    .title("Captu")
    .decorations(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(false)
    .shadow(false)
    .transparent(true)
    .visible(false)
    .build()
}

/// Deja una ventana de overlay lista por monitor para que la primera captura sea inmediata.
pub fn prewarm_overlays<R: Runtime>(app: &AppHandle<R>) {
    let count = Monitor::all().map(|m| m.len()).unwrap_or(1);
    for index in 0..count {
        if app.get_webview_window(&overlay_label(index)).is_none() {
            let _ = build_overlay(app, index);
        }
    }
}

fn grab_some_frames() -> Result<Vec<Frame>, String> {
    match grab_frames()? {
        frames if frames.is_empty() => Err("No se encontró ningún monitor".into()),
        frames => Ok(frames),
    }
}

pub fn start<R: Runtime>(app: &AppHandle<R>, mode: CaptureMode) -> Result<(), String> {
    let state = app.state::<AppState>();
    if state.capturing.swap(true, Ordering::SeqCst) {
        return Ok(());
    }
    let result = grab_some_frames().and_then(|frames| present(app, mode, frames));
    if result.is_err() {
        state.capturing.store(false, Ordering::SeqCst);
    }
    result
}

/// Para el menú de la bandeja y los atajos, que corren en el hilo principal: la imagen de los
/// monitores se saca en segundo plano y solo el armado de las ventanas vuelve al hilo principal,
/// así la app nunca deja de responder.
pub fn begin<R: Runtime>(app: &AppHandle<R>, mode: CaptureMode) {
    if app
        .state::<AppState>()
        .capturing
        .swap(true, Ordering::SeqCst)
    {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let frames = grab_some_frames();
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            let result = frames.and_then(|f| present(&handle, mode, f));
            if result.is_err() {
                handle
                    .state::<AppState>()
                    .capturing
                    .store(false, Ordering::SeqCst);
            }
        });
    });
}

fn present<R: Runtime>(
    app: &AppHandle<R>,
    mode: CaptureMode,
    frames: Vec<Frame>,
) -> Result<(), String> {
    let state = app.state::<AppState>();
    let session = state.session.fetch_add(1, Ordering::SeqCst) + 1;
    *state.mode.lock().unwrap() = Some(mode);

    for (index, frame) in frames.iter().enumerate() {
        let window = match app.get_webview_window(&overlay_label(index)) {
            Some(window) => window,
            None => build_overlay(app, index).map_err(|e| e.to_string())?,
        };
        let _ = window.set_position(PhysicalPosition::new(frame.x, frame.y));
        let _ = window.set_size(PhysicalSize::new(frame.image.width(), frame.image.height()));
    }

    let mut extra = frames.len();
    while let Some(window) = app.get_webview_window(&overlay_label(extra)) {
        let _ = window.destroy();
        extra += 1;
    }

    *state.frames.lock().unwrap() = frames;
    let _ = app.emit("capture-start", session);
    Ok(())
}

pub fn session_for<R: Runtime>(app: &AppHandle<R>, label: &str) -> Option<OverlaySession> {
    let state = app.state::<AppState>();
    if !state.capturing.load(Ordering::SeqCst) {
        return None;
    }
    let monitor: usize = label.strip_prefix(OVERLAY_PREFIX)?.parse().ok()?;
    let frames = state.frames.lock().unwrap();
    let frame = frames.get(monitor)?;
    Some(OverlaySession {
        session: state.session.load(Ordering::SeqCst),
        mode: (*state.mode.lock().unwrap())?,
        monitor,
        width: frame.image.width(),
        height: frame.image.height(),
        scale: frame.scale,
        windows: frame.windows.clone(),
    })
}

pub fn hide_overlays<R: Runtime>(app: &AppHandle<R>) {
    for (label, window) in app.webview_windows() {
        if label.starts_with(OVERLAY_PREFIX) {
            let _ = window.hide();
        }
    }
}

pub fn end<R: Runtime>(app: &AppHandle<R>) {
    hide_overlays(app);
    let state = app.state::<AppState>();
    state.frames.lock().unwrap().clear();
    *state.mode.lock().unwrap() = None;
    state.capturing.store(false, Ordering::SeqCst);
    let _ = app.emit("capture-end", ());
}

pub fn monitor_under_cursor<R: Runtime>(app: &AppHandle<R>) -> Option<Monitor> {
    let cursor = app.cursor_position().ok()?;
    Monitor::from_point(cursor.x as i32, cursor.y as i32)
        .ok()
        .or_else(|| Monitor::all().ok()?.into_iter().next())
}

pub fn capture_monitor(monitor: &Monitor) -> Result<RgbaImage, String> {
    monitor.capture_image().map_err(|e| e.to_string())
}

/// Título de la ventana que está bajo el centro de una zona del monitor, para nombrar el archivo.
pub fn window_title_at<R: Runtime>(
    app: &AppHandle<R>,
    monitor: usize,
    left: u32,
    top: u32,
    width: u32,
    height: u32,
) -> Option<String> {
    let state = app.state::<AppState>();
    let frames = state.frames.lock().unwrap();
    let frame = frames.get(monitor)?;
    let (cx, cy) = (
        left as i32 + width as i32 / 2,
        top as i32 + height as i32 / 2,
    );
    frame
        .windows
        .iter()
        .find(|w| {
            cx >= w.x && cx <= w.x + w.width as i32 && cy >= w.y && cy <= w.y + w.height as i32
        })
        .map(|w| w.title.clone())
}
