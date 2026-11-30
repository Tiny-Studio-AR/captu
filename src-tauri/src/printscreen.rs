use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_store::StoreExt;

use crate::settings::{self, STORE_FILE};
use crate::{shortcuts, tray};

const KEY: &str = "PrintScreen";

#[cfg(windows)]
fn set_windows_snipping(enabled: bool) -> Result<(), String> {
    use winreg::RegKey;
    use winreg::enums::HKEY_CURRENT_USER;
    let (key, _) = RegKey::predef(HKEY_CURRENT_USER)
        .create_subkey("Control Panel\\Keyboard")
        .map_err(|e| e.to_string())?;
    key.set_value("PrintScreenKeyForSnippingEnabled", &(enabled as u32))
        .map_err(|e| e.to_string())
}

#[cfg(not(windows))]
fn set_windows_snipping(_enabled: bool) -> Result<(), String> {
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintScreenResult {
    pub enabled: bool,
    pub taken: bool,
}

fn save_area_shortcut(app: &AppHandle, accelerator: &str) -> Result<(), String> {
    let store = app.store(STORE_FILE).map_err(|e| e.to_string())?;
    let mut value = store
        .get("settings")
        .unwrap_or_else(|| serde_json::json!({}));
    if let Some(object) = value.as_object_mut() {
        object.insert("shortcutArea".into(), accelerator.into());
    }
    store.set("settings", value);
    store.save().map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn set_printscreen(app: AppHandle, enable: bool) -> Result<PrintScreenResult, String> {
    set_windows_snipping(!enable)?;
    let accelerator = if enable {
        KEY.to_string()
    } else {
        settings::Settings::default().shortcut_area
    };
    save_area_shortcut(&app, &accelerator)?;
    let failed = shortcuts::register(&app);
    tray::refresh(&app);
    Ok(PrintScreenResult {
        enabled: enable,
        taken: enable && failed.iter().any(|name| name == "area"),
    })
}

#[tauri::command]
pub async fn open_installed_apps(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url("ms-settings:appsfeatures", None::<&str>)
        .map_err(|e| e.to_string())
}
