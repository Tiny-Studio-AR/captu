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

/// Si Windows sigue usando Impr Pant para el Recorte. Sin valor guardado, Windows 11 lo trae activado.
#[cfg(windows)]
fn windows_snipping_enabled() -> bool {
    use winreg::RegKey;
    use winreg::enums::HKEY_CURRENT_USER;
    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey("Control Panel\\Keyboard")
        .and_then(|key| key.get_value::<u32, _>("PrintScreenKeyForSnippingEnabled"))
        .map(|value| value != 0)
        .unwrap_or(true)
}

#[cfg(not(windows))]
fn windows_snipping_enabled() -> bool {
    false
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintScreenResult {
    pub enabled: bool,
    pub taken: bool,
    pub apps: Vec<String>,
    /// Versión de la Store: falta apagar la opción en la configuración de Windows.
    pub windows: bool,
}

const KNOWN_APPS: &[(&str, &str)] = &[
    ("screenshothd", "Screenshot HD"),
    ("lightshot", "Lightshot"),
    ("greenshot", "Greenshot"),
    ("sharex", "ShareX"),
    ("picpick", "PicPick"),
    ("snagit", "Snagit"),
    ("flameshot", "Flameshot"),
    ("gyazo", "Gyazo"),
    ("screenpresso", "Screenpresso"),
    ("monosnap", "Monosnap"),
];

#[cfg(windows)]
fn running_processes() -> Vec<String> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW,
        TH32CS_SNAPPROCESS,
    };
    let mut names = Vec::new();
    unsafe {
        let Ok(snapshot) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return names;
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        if Process32FirstW(snapshot, &mut entry).is_ok() {
            loop {
                let len = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(0);
                names.push(String::from_utf16_lossy(&entry.szExeFile[..len]).to_lowercase());
                if Process32NextW(snapshot, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snapshot);
    }
    names
}

#[cfg(not(windows))]
fn running_processes() -> Vec<String> {
    Vec::new()
}

#[tauri::command]
pub fn screenshot_apps() -> Vec<String> {
    let processes = running_processes();
    let mut found: Vec<String> = KNOWN_APPS
        .iter()
        .filter(|(exe, _)| processes.iter().any(|p| p.contains(exe)))
        .map(|(_, name)| name.to_string())
        .collect();
    found.dedup();
    found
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

/// La versión de la Store no puede escribir el registro de Windows: el usuario apaga la opción
/// del Recorte desde la configuración y Captu solo lo comprueba.
fn store_needs_windows_change(enable: bool) -> bool {
    enable && crate::store::is_packaged() && windows_snipping_enabled()
}

#[tauri::command]
pub async fn printscreen_status(app: AppHandle) -> PrintScreenResult {
    let enabled = settings::load(&app).shortcut_area == KEY;
    let windows = store_needs_windows_change(enabled);
    if enabled && !windows {
        shortcuts::register(&app);
    }
    PrintScreenResult {
        enabled,
        taken: false,
        apps: if enabled {
            screenshot_apps()
        } else {
            Vec::new()
        },
        windows,
    }
}

#[tauri::command]
pub async fn open_printscreen_settings(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url("ms-settings:easeofaccess-keyboard", None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn set_printscreen(app: AppHandle, enable: bool) -> Result<PrintScreenResult, String> {
    if !crate::store::is_packaged() {
        set_windows_snipping(!enable)?;
    }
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
        apps: if enable {
            screenshot_apps()
        } else {
            Vec::new()
        },
        windows: store_needs_windows_change(enable),
    })
}

#[tauri::command]
pub async fn open_installed_apps(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url("ms-settings:appsfeatures", None::<&str>)
        .map_err(|e| e.to_string())
}
