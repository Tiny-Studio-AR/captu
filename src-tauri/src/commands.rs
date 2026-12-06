use std::sync::atomic::Ordering;

use image::RgbaImage;
use serde::Serialize;
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WebviewWindow};
use tauri_plugin_clipboard_manager::ClipboardExt;

use crate::capture::{self, OverlaySession};
use crate::state::{AppState, CaptureMode, ToastPayload};
use crate::{ocr, output, record, scroll, settings, shortcuts};

#[tauri::command]
pub fn overlay_session(app: AppHandle, window: WebviewWindow) -> Option<OverlaySession> {
    capture::session_for(&app, window.label())
}

#[tauri::command]
pub fn overlay_ready(app: AppHandle, window: WebviewWindow) {
    let _ = window.show();
    let under_cursor = capture::monitor_under_cursor(&app).and_then(|m| m.x().ok().zip(m.y().ok()));
    let position = window.outer_position().ok().map(|p| (p.x, p.y));
    if under_cursor.is_none() || under_cursor == position {
        let _ = window.set_focus();
    }
}

#[tauri::command]
pub async fn start_capture(app: AppHandle, mode: CaptureMode) -> Result<(), String> {
    capture::start(&app, mode)
}

#[tauri::command]
pub fn cancel_capture(app: AppHandle) {
    capture::end(&app);
}

fn header<'a>(request: &'a Request<'_>, name: &str) -> Option<&'a str> {
    request.headers().get(name)?.to_str().ok()
}

fn header_num<T: std::str::FromStr>(request: &Request<'_>, name: &str) -> Result<T, String> {
    header(request, name)
        .and_then(|v| v.parse().ok())
        .ok_or_else(|| format!("Falta el dato {name}"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FinishResult {
    pub text: Option<String>,
    pub path: Option<String>,
}

#[tauri::command]
pub async fn finish_capture(app: AppHandle, request: Request<'_>) -> Result<FinishResult, String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("La imagen no llegó".into());
    };
    let width: u32 = header_num(&request, "x-width")?;
    let height: u32 = header_num(&request, "x-height")?;
    let action = header(&request, "x-action").unwrap_or("copy").to_string();
    let image =
        RgbaImage::from_raw(width, height, data.clone()).ok_or("La imagen llegó incompleta")?;

    if action == "ocr" {
        let text = tauri::async_runtime::spawn_blocking(move || ocr::recognize(&image))
            .await
            .map_err(|e| e.to_string())??;
        if !text.trim().is_empty() {
            app.clipboard()
                .write_text(text.clone())
                .map_err(|e| e.to_string())?;
        }
        return Ok(FinishResult {
            text: Some(text),
            path: None,
        });
    }

    let monitor: usize = header_num(&request, "x-monitor").unwrap_or(0);
    let left: i32 = header_num(&request, "x-left").unwrap_or(0);
    let top: i32 = header_num(&request, "x-top").unwrap_or(0);
    let (origin, scale, area, title) = {
        let state = app.state::<AppState>();
        let frames = state.frames.lock().unwrap();
        frames
            .get(monitor)
            .map(|f| {
                let (cx, cy) = (left + width as i32 / 2, top + height as i32 / 2);
                let title = f
                    .windows
                    .iter()
                    .find(|w| {
                        cx >= w.x
                            && cx <= w.x + w.width as i32
                            && cy >= w.y
                            && cy <= w.y + w.height as i32
                    })
                    .map(|w| w.title.clone());
                (
                    (f.x, f.y),
                    f.scale,
                    Some((f.x, f.y, f.image.width(), f.image.height())),
                    title,
                )
            })
            .unwrap_or(((0, 0), 1.0, None, None))
    };
    let title = title.as_deref();

    capture::end(&app);
    output::shutter(&app);

    let mut path = None;
    match action.as_str() {
        "save" => {
            let saved = output::save_image(&app, &image, title)?
                .display()
                .to_string();
            output::toast(&app, "saved", Some(saved.clone()), area);
            path = Some(saved);
        }
        "pin" => output::open_pin(
            &app,
            image,
            PhysicalPosition::new(origin.0 + left, origin.1 + top),
            scale,
        )?,
        "stash" => {
            if settings::load(&app).auto_save {
                path = output::save_image(&app, &image, title)
                    .ok()
                    .map(|p| p.display().to_string());
            }
            output::stash_capture(&app, image);
            let count = output::stash_count(&app).to_string();
            output::toast(&app, "stashed", Some(count), area);
        }
        _ => {
            output::copy_image(&app, &image)?;
            if settings::load(&app).auto_save {
                path = output::save_image(&app, &image, title)
                    .ok()
                    .map(|p| p.display().to_string());
            }
            output::toast(&app, "copied", path.clone(), area);
        }
    }
    Ok(FinishResult { text: None, path })
}

pub fn capture_screen_to_file(app: &AppHandle) -> Result<(), String> {
    let monitor = capture::monitor_under_cursor(app).ok_or("No se encontró el monitor")?;
    let image = capture::capture_monitor(&monitor)?;
    let saved = output::save_image(app, &image, None)?.display().to_string();
    output::shutter(app);
    let area = (
        monitor.x().unwrap_or(0),
        monitor.y().unwrap_or(0),
        monitor.width().unwrap_or(0),
        monitor.height().unwrap_or(0),
    );
    output::toast(app, "saved", Some(saved), Some(area));
    Ok(())
}

#[tauri::command]
pub async fn capture_screen(app: AppHandle) -> Result<(), String> {
    capture_screen_to_file(&app)
}

#[tauri::command]
pub fn main_ready(app: AppHandle, window: WebviewWindow) {
    let started_hidden = crate::store::started_by_system();
    let state = app.state::<AppState>();
    if !started_hidden && !state.main_shown.swap(true, Ordering::SeqCst) {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[tauri::command]
pub async fn open_output_folder(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let settings = settings::load(&app);
    let folder = settings::output_folder(&app, &settings);
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    app.opener()
        .open_path(folder.display().to_string(), None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn reveal_last_saved(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let path = {
        let state = app.state::<AppState>();
        let toast = state.toast.lock().unwrap();
        toast
            .as_ref()
            .filter(|t| t.kind == "saved" || t.kind == "copied" || t.kind == "gif")
            .and_then(|t| t.detail.clone())
    };
    match path {
        Some(path) => app
            .opener()
            .reveal_item_in_dir(path)
            .map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

#[tauri::command]
pub fn toast_current(app: AppHandle) -> Option<ToastPayload> {
    app.state::<AppState>().toast.lock().unwrap().clone()
}

/// El aviso se cierra del todo: dejarlo oculto mantiene un navegador entero en memoria.
#[tauri::command]
pub async fn toast_hide(window: WebviewWindow) {
    let _ = window.destroy();
}

#[tauri::command]
pub async fn show_toast(app: AppHandle, kind: String, detail: Option<String>) {
    output::toast(&app, &kind, detail, None);
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StashEntry {
    pub id: u32,
    pub created: i64,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub note: String,
}

#[tauri::command]
pub fn stash_list(app: AppHandle) -> Vec<StashEntry> {
    let state = app.state::<AppState>();
    let stash = state.stash.lock().unwrap();
    stash
        .iter()
        .rev()
        .map(|item| StashEntry {
            id: item.id,
            created: item.created,
            width: item.image.as_ref().map(|i| i.width()),
            height: item.image.as_ref().map(|i| i.height()),
            note: item.note.clone(),
        })
        .collect()
}

fn stash_image(app: &AppHandle, id: u32) -> Result<RgbaImage, String> {
    let state = app.state::<AppState>();
    let stash = state.stash.lock().unwrap();
    stash
        .iter()
        .find(|item| item.id == id)
        .and_then(|item| item.image.clone())
        .ok_or_else(|| "Esa captura ya no está en el baúl".into())
}

fn stash_note(app: &AppHandle, id: u32) -> String {
    let state = app.state::<AppState>();
    let stash = state.stash.lock().unwrap();
    stash
        .iter()
        .find(|item| item.id == id)
        .map(|item| item.note.clone())
        .unwrap_or_default()
}

#[tauri::command]
pub async fn stash_action(
    app: AppHandle,
    id: u32,
    action: String,
) -> Result<Option<String>, String> {
    match action.as_str() {
        "remove" => {
            app.state::<AppState>()
                .stash
                .lock()
                .unwrap()
                .retain(|item| item.id != id);
            crate::stash::remove_files(&app, id);
            crate::stash::save_index(&app);
            let _ = app.emit("stash-changed", ());
            Ok(None)
        }
        "save" => {
            let path = output::save_image(&app, &stash_image(&app, id)?, None)?;
            Ok(Some(path.display().to_string()))
        }
        "pin" => {
            let image = stash_image(&app, id)?;
            let scale = app
                .get_webview_window("stash")
                .and_then(|w| w.scale_factor().ok())
                .unwrap_or(1.0) as f32;
            let position = app
                .cursor_position()
                .map(|p| PhysicalPosition::new(p.x as i32 - 40, p.y as i32 - 40))
                .unwrap_or(PhysicalPosition::new(120, 120));
            output::open_pin(&app, image, position, scale)?;
            Ok(None)
        }
        "copy-note" => {
            app.clipboard()
                .write_text(stash_note(&app, id))
                .map_err(|e| e.to_string())?;
            Ok(None)
        }
        _ => {
            match stash_image(&app, id) {
                Ok(image) => output::copy_image(&app, &image)?,
                Err(_) => app
                    .clipboard()
                    .write_text(stash_note(&app, id))
                    .map_err(|e| e.to_string())?,
            }
            Ok(None)
        }
    }
}

#[tauri::command]
pub fn stash_set_note(app: AppHandle, id: u32, note: String) {
    let state = app.state::<AppState>();
    if let Some(item) = state
        .stash
        .lock()
        .unwrap()
        .iter_mut()
        .find(|item| item.id == id)
    {
        item.note = note;
    }
    crate::stash::save_index(&app);
}

#[tauri::command]
pub async fn stash_add_note(app: AppHandle, note: String) {
    if !note.trim().is_empty() {
        output::push_stash(&app, None, note);
        let count = output::stash_count(&app).to_string();
        output::toast(&app, "noted", Some(count), None);
    }
}

#[tauri::command]
pub async fn stash_save_all(app: AppHandle) -> Result<usize, String> {
    let images: Vec<RgbaImage> = {
        let state = app.state::<AppState>();
        let stash = state.stash.lock().unwrap();
        stash.iter().filter_map(|item| item.image.clone()).collect()
    };
    for image in &images {
        output::save_image(&app, image, None)?;
    }
    Ok(images.len())
}

#[tauri::command]
pub fn stash_clear(app: AppHandle) {
    app.state::<AppState>().stash.lock().unwrap().clear();
    crate::stash::clear_files(&app);
    let _ = app.emit("stash-changed", ());
}

#[tauri::command]
pub async fn open_note(app: AppHandle) {
    output::open_note(&app);
}

#[tauri::command]
pub async fn close_note(window: WebviewWindow) {
    let _ = window.destroy();
}

#[tauri::command]
pub async fn pin_close(app: AppHandle, window: WebviewWindow) {
    if let Some(id) = window
        .label()
        .strip_prefix("pin-")
        .and_then(|id| id.parse::<u32>().ok())
    {
        app.state::<AppState>().pins.lock().unwrap().remove(&id);
    }
    let _ = window.destroy();
}

#[tauri::command]
pub async fn open_stash(app: AppHandle) {
    output::show_stash(&app);
}

#[tauri::command]
pub fn output_folder(app: AppHandle) -> String {
    let settings = settings::load(&app);
    settings::output_folder(&app, &settings)
        .display()
        .to_string()
}

#[tauri::command]
pub fn apply_settings(app: AppHandle) -> Vec<String> {
    let failed = shortcuts::register(&app);
    crate::tray::refresh(&app);
    failed
}

#[tauri::command]
pub async fn start_scroll(
    app: AppHandle,
    monitor: usize,
    left: u32,
    top: u32,
    width: u32,
    height: u32,
) -> Result<(), String> {
    scroll::start(app, monitor, left, top, width, height)
}

#[tauri::command]
pub fn stop_scroll(app: AppHandle) {
    scroll::stop(&app);
}

#[tauri::command]
pub async fn start_record(
    app: AppHandle,
    monitor: usize,
    left: u32,
    top: u32,
    width: u32,
    height: u32,
) -> Result<(), String> {
    let title = capture::window_title_at(&app, monitor, left, top, width, height);
    record::start(app, monitor, left, top, width, height, title)
}

#[tauri::command]
pub async fn stop_record(app: AppHandle) {
    record::stop(&app);
}
