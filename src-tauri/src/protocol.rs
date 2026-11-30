use std::io::Cursor;

use image::imageops::FilterType;
use image::{ImageFormat as Codec, RgbaImage};
use tauri::http::{Request, Response, StatusCode};
use tauri::{AppHandle, Manager, Runtime};

use crate::state::AppState;

fn respond(bytes: Vec<u8>, mime: &str) -> Response<Vec<u8>> {
    Response::builder()
        .status(StatusCode::OK)
        .header("Content-Type", mime)
        .header("Access-Control-Allow-Origin", "*")
        .header("Cache-Control", "no-store")
        .body(bytes)
        .unwrap()
}

fn not_found() -> Response<Vec<u8>> {
    Response::builder()
        .status(StatusCode::NOT_FOUND)
        .header("Access-Control-Allow-Origin", "*")
        .body(Vec::new())
        .unwrap()
}

fn encode(image: &RgbaImage, codec: Codec) -> Option<Vec<u8>> {
    let mut bytes = Vec::new();
    image.write_to(&mut Cursor::new(&mut bytes), codec).ok()?;
    Some(bytes)
}

pub fn handle<R: Runtime>(app: &AppHandle<R>, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let state = app.state::<AppState>();
    let parts: Vec<&str> = request.uri().path().trim_matches('/').split('/').collect();
    let id = |i: usize| parts.get(i).and_then(|p| p.parse::<u32>().ok());

    let found = match parts.first().copied() {
        Some("frame") => id(1).and_then(|i| {
            let frames = state.frames.lock().unwrap();
            encode(&frames.get(i as usize)?.image, Codec::Bmp).map(|b| (b, "image/bmp"))
        }),
        Some("pin") => id(1).and_then(|i| {
            let pins = state.pins.lock().unwrap();
            encode(pins.get(&i)?, Codec::Bmp).map(|b| (b, "image/bmp"))
        }),
        Some("stash") => id(1).and_then(|i| {
            let stash = state.stash.lock().unwrap();
            let image = stash.iter().find(|item| item.id == i)?.image.as_ref()?;
            let width = 720.min(image.width());
            let height =
                (image.height() as f32 * width as f32 / image.width() as f32).max(1.0) as u32;
            let thumb = image::imageops::resize(image, width, height, FilterType::Triangle);
            encode(&thumb, Codec::Png).map(|b| (b, "image/png"))
        }),
        _ => None,
    };

    match found {
        Some((bytes, mime)) => respond(bytes, mime),
        None => not_found(),
    }
}
