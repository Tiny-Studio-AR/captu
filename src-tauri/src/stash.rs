use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Runtime};

use crate::state::{AppState, StashItem};

const MAX_ITEMS: usize = 60;

#[derive(Serialize, Deserialize)]
struct Entry {
    id: u32,
    created: i64,
    note: String,
    image: bool,
}

fn dir<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    let path = app.path().app_data_dir().ok()?.join("stash");
    std::fs::create_dir_all(&path).ok()?;
    Some(path)
}

fn image_path(dir: &std::path::Path, id: u32) -> PathBuf {
    dir.join(format!("{id}.png"))
}

pub fn save_index<R: Runtime>(app: &AppHandle<R>) {
    let Some(dir) = dir(app) else { return };
    let entries: Vec<Entry> = {
        let state = app.state::<AppState>();
        let stash = state.stash.lock().unwrap();
        stash
            .iter()
            .map(|item| Entry {
                id: item.id,
                created: item.created,
                note: item.note.clone(),
                image: item.image.is_some(),
            })
            .collect()
    };
    if let Ok(json) = serde_json::to_vec(&entries) {
        let _ = std::fs::write(dir.join("index.json"), json);
    }
}

pub fn store_image<R: Runtime>(app: &AppHandle<R>, item: &StashItem) {
    let (Some(dir), Some(image)) = (dir(app), item.image.as_ref()) else {
        return;
    };
    let _ = image.save(image_path(&dir, item.id));
}

pub fn remove_files<R: Runtime>(app: &AppHandle<R>, id: u32) {
    if let Some(dir) = dir(app) {
        let _ = std::fs::remove_file(image_path(&dir, id));
    }
}

pub fn clear_files<R: Runtime>(app: &AppHandle<R>) {
    if let Some(dir) = dir(app) {
        let _ = std::fs::remove_dir_all(&dir);
    }
}

pub fn trim<R: Runtime>(app: &AppHandle<R>) {
    let removed: Vec<u32> = {
        let state = app.state::<AppState>();
        let mut stash = state.stash.lock().unwrap();
        let extra = stash.len().saturating_sub(MAX_ITEMS);
        stash.drain(..extra).map(|item| item.id).collect()
    };
    for id in removed {
        remove_files(app, id);
    }
}

pub fn load<R: Runtime>(app: &AppHandle<R>) {
    let Some(dir) = dir(app) else { return };
    let Ok(bytes) = std::fs::read(dir.join("index.json")) else {
        return;
    };
    let Ok(entries) = serde_json::from_slice::<Vec<Entry>>(&bytes) else {
        return;
    };
    let items: Vec<StashItem> = entries
        .into_iter()
        .filter_map(|entry| {
            let image = if entry.image {
                Some(image::open(image_path(&dir, entry.id)).ok()?.to_rgba8())
            } else {
                None
            };
            Some(StashItem {
                id: entry.id,
                created: entry.created,
                image,
                note: entry.note,
            })
        })
        .collect();
    let state = app.state::<AppState>();
    state.reserve_ids(items.iter().map(|item| item.id).max().unwrap_or(0));
    *state.stash.lock().unwrap() = items;
}
