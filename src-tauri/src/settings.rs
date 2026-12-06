use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_store::StoreExt;

pub const STORE_FILE: &str = "settings.json";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ImageFormat {
    Png,
    Jpg,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub language: String,
    pub format: ImageFormat,
    pub folder: Option<String>,
    pub sound: bool,
    pub auto_save: bool,
    pub shortcut_area: String,
    pub shortcut_screen: String,
    pub shortcut_text: String,
    pub shortcut_scroll: String,
    pub shortcut_record: String,
    pub shortcut_note: String,
    pub version: u32,
}

const SETTINGS_VERSION: u32 = 2;

impl Default for Settings {
    fn default() -> Self {
        Self {
            language: "auto".into(),
            format: ImageFormat::Png,
            folder: None,
            sound: false,
            auto_save: false,
            shortcut_area: "CommandOrControl+Alt+A".into(),
            shortcut_screen: "CommandOrControl+Alt+P".into(),
            shortcut_text: "CommandOrControl+Alt+T".into(),
            shortcut_scroll: "CommandOrControl+Alt+D".into(),
            shortcut_record: "CommandOrControl+Alt+G".into(),
            shortcut_note: "CommandOrControl+Alt+N".into(),
            version: SETTINGS_VERSION,
        }
    }
}

pub fn load<R: Runtime>(app: &AppHandle<R>) -> Settings {
    let Some(value) = app
        .store(STORE_FILE)
        .ok()
        .and_then(|store| store.get("settings"))
    else {
        return Settings::default();
    };
    let legacy = value.get("version").is_none();
    let mut settings: Settings = serde_json::from_value(value).unwrap_or_default();
    if legacy && settings.shortcut_scroll.is_empty() {
        settings.shortcut_scroll = Settings::default().shortcut_scroll;
    }
    settings
}

pub fn output_folder<R: Runtime>(app: &AppHandle<R>, settings: &Settings) -> PathBuf {
    if let Some(folder) = settings.folder.as_ref().filter(|f| !f.is_empty()) {
        return PathBuf::from(folder);
    }
    app.path()
        .picture_dir()
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("Captu")
}

pub fn is_spanish(settings: &Settings) -> bool {
    match settings.language.as_str() {
        "es" => true,
        "en" => false,
        _ => sys_locale::get_locale()
            .map(|l| l.to_lowercase().starts_with("es"))
            .unwrap_or(true),
    }
}

pub fn display_shortcut(shortcut: &str) -> String {
    shortcut
        .split('+')
        .map(|part| match part {
            "CommandOrControl" | "CmdOrCtrl" | "Control" => "Ctrl",
            "PrintScreen" => "Impr Pant",
            other => other,
        })
        .collect::<Vec<_>>()
        .join("+")
}

#[cfg(test)]
mod tests {
    use super::display_shortcut;

    #[test]
    fn shortcuts_read_like_the_keyboard() {
        assert_eq!(display_shortcut("CommandOrControl+Alt+A"), "Ctrl+Alt+A");
        assert_eq!(display_shortcut("PrintScreen"), "Impr Pant");
        assert_eq!(
            display_shortcut("Control+Shift+PrintScreen"),
            "Ctrl+Shift+Impr Pant"
        );
    }
}
