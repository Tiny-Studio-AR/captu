use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

use crate::state::CaptureMode;
use crate::{capture, commands, output, settings};

const TRAY_ID: &str = "captu";

fn tray_icon(app: &AppHandle) -> Image<'static> {
    let scale = app
        .primary_monitor()
        .ok()
        .flatten()
        .map(|m| m.scale_factor())
        .unwrap_or(1.0);
    let bytes: &[u8] = if scale >= 1.75 {
        include_bytes!("../icons/tray-32.png")
    } else if scale >= 1.25 {
        include_bytes!("../icons/tray-24.png")
    } else {
        include_bytes!("../icons/tray-16.png")
    };
    Image::from_bytes(bytes).expect("ícono de bandeja válido")
}

fn build_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let s = settings::load(app);
    let es = settings::is_spanish(&s);
    let t = |es_text: &'static str, en_text: &'static str| if es { es_text } else { en_text };
    let accel = |value: &str| (!value.is_empty()).then(|| settings::display_shortcut(value));

    let area = MenuItem::with_id(
        app,
        "area",
        t("Capturar área", "Capture area"),
        true,
        accel(&s.shortcut_area),
    )?;
    let screen = MenuItem::with_id(
        app,
        "screen",
        t("Capturar pantalla a archivo", "Capture screen to file"),
        true,
        accel(&s.shortcut_screen),
    )?;
    let text = MenuItem::with_id(
        app,
        "text",
        t("Capturar texto", "Capture text"),
        true,
        accel(&s.shortcut_text),
    )?;
    let scroll = MenuItem::with_id(
        app,
        "scroll",
        t("Capturar con scroll", "Scrolling capture"),
        true,
        accel(&s.shortcut_scroll),
    )?;
    let note = MenuItem::with_id(
        app,
        "note",
        t("Nota rápida", "Quick note"),
        true,
        accel(&s.shortcut_note),
    )?;
    let stash = MenuItem::with_id(app, "stash", t("Baúl", "Stash"), true, None::<&str>)?;
    let prefs = MenuItem::with_id(
        app,
        "settings",
        t("Ajustes", "Settings"),
        true,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", t("Salir", "Quit"), true, None::<&str>)?;
    let sep = || PredefinedMenuItem::separator(app);

    Menu::with_items(
        app,
        &[
            &area,
            &screen,
            &text,
            &scroll,
            &sep()?,
            &note,
            &stash,
            &prefs,
            &sep()?,
            &quit,
        ],
    )
}

pub fn show_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let menu = build_menu(app)?;
    TrayIconBuilder::with_id(TRAY_ID)
        .icon(tray_icon(app))
        .tooltip("Captu")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "area" => drop(capture::start(app, CaptureMode::Area)),
            "text" => drop(capture::start(app, CaptureMode::Text)),
            "scroll" => drop(capture::start(app, CaptureMode::Scroll)),
            "screen" => drop(commands::capture_screen_to_file(app)),
            "note" => output::open_note(app),
            "stash" => output::show_stash(app),
            "settings" => show_settings(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = capture::start(tray.app_handle(), CaptureMode::Area);
            }
        })
        .build(app)?;
    Ok(())
}

pub fn hint_once(app: &AppHandle) {
    use tauri_plugin_store::StoreExt;
    let Ok(store) = app.store(settings::STORE_FILE) else {
        return;
    };
    if store.get("trayHintShown").is_some() {
        return;
    }
    store.set("trayHintShown", true);
    let _ = store.save();
    output::toast(app, "tray", None, None);
}

pub fn refresh(app: &AppHandle) {
    if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY_ID), build_menu(app)) {
        let _ = tray.set_menu(Some(menu));
    }
}
