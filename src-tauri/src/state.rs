use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};

use image::RgbaImage;
use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CaptureMode {
    Area,
    Text,
    Scroll,
    Record,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowRect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub title: String,
}

pub struct Frame {
    pub image: RgbaImage,
    pub x: i32,
    pub y: i32,
    pub scale: f32,
    pub windows: Vec<WindowRect>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToastPayload {
    pub id: u32,
    pub kind: String,
    pub detail: Option<String>,
}

pub struct StashItem {
    pub id: u32,
    pub created: i64,
    pub image: Option<RgbaImage>,
    pub note: String,
}

#[derive(Default)]
pub struct AppState {
    pub capturing: AtomicBool,
    pub session: AtomicU32,
    pub mode: Mutex<Option<CaptureMode>>,
    pub frames: Mutex<Vec<Frame>>,
    pub pins: Mutex<HashMap<u32, RgbaImage>>,
    pub stash: Mutex<Vec<StashItem>>,
    pub scroll_stop: AtomicBool,
    pub record_stop: AtomicBool,
    pub main_shown: AtomicBool,
    pub toast: Mutex<Option<ToastPayload>>,
    next_id: AtomicU32,
}

impl AppState {
    pub fn next_id(&self) -> u32 {
        self.next_id.fetch_add(1, Ordering::SeqCst) + 1
    }

    pub fn reserve_ids(&self, max: u32) {
        self.next_id.fetch_max(max, Ordering::SeqCst);
    }
}
