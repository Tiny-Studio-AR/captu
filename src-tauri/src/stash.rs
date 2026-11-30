use std::path::{Path, PathBuf};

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

fn image_path(dir: &Path, id: u32) -> PathBuf {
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
    write_entries(&dir, &entries);
}

fn write_entries(dir: &Path, entries: &[Entry]) {
    if let Ok(json) = serde_json::to_vec(entries) {
        let _ = std::fs::write(dir.join("index.json"), json);
    }
}

fn read_items(dir: &Path) -> Vec<StashItem> {
    let Ok(bytes) = std::fs::read(dir.join("index.json")) else {
        return Vec::new();
    };
    let Ok(entries) = serde_json::from_slice::<Vec<Entry>>(&bytes) else {
        return Vec::new();
    };
    entries
        .into_iter()
        .filter_map(|entry| {
            let image = if entry.image {
                Some(image::open(image_path(dir, entry.id)).ok()?.to_rgba8())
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
        .collect()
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
    let items = read_items(&dir);
    if items.is_empty() {
        return;
    }
    let state = app.state::<AppState>();
    state.reserve_ids(items.iter().map(|item| item.id).max().unwrap_or(0));
    *state.stash.lock().unwrap() = items;
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("captu-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn entry(id: u32, note: &str, image: bool) -> Entry {
        Entry {
            id,
            created: 1_700_000_000 + i64::from(id),
            note: note.into(),
            image,
        }
    }

    #[test]
    fn reads_back_captures_and_notes() {
        let dir = temp_dir("roundtrip");
        RgbaImage::from_pixel(4, 3, Rgba([255, 59, 48, 255]))
            .save(image_path(&dir, 1))
            .unwrap();
        write_entries(
            &dir,
            &[entry(1, "con nota", true), entry(2, "solo texto", false)],
        );

        let items = read_items(&dir);

        assert_eq!(items.len(), 2);
        let image = items[0].image.as_ref().unwrap();
        assert_eq!((image.width(), image.height()), (4, 3));
        assert_eq!(image.get_pixel(0, 0), &Rgba([255, 59, 48, 255]));
        assert_eq!(items[0].note, "con nota");
        assert!(items[1].image.is_none());
        assert_eq!(items[1].note, "solo texto");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn skips_captures_whose_file_is_gone() {
        let dir = temp_dir("missing");
        write_entries(&dir, &[entry(1, "", true), entry(2, "queda", false)]);

        let items = read_items(&dir);

        assert_eq!(items.len(), 1);
        assert_eq!(items[0].id, 2);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn empty_or_broken_index_gives_nothing() {
        let dir = temp_dir("broken");
        assert!(read_items(&dir).is_empty());
        std::fs::write(dir.join("index.json"), b"{no es json").unwrap();
        assert!(read_items(&dir).is_empty());
        let _ = std::fs::remove_dir_all(dir);
    }
}
