use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use crate::state::CaptureMode;
use crate::{capture, commands, output, settings};

#[derive(Clone, Copy)]
enum Action {
    Capture(CaptureMode),
    Screen,
    Note,
}

fn run(app: &AppHandle, action: Action) {
    if let Action::Capture(mode) = action {
        capture::begin(app, mode);
        return;
    }
    let app = app.clone();
    let _ = app.clone().run_on_main_thread(move || {
        let _ = match action {
            Action::Capture(_) => Ok(()),
            Action::Screen => commands::capture_screen_to_file(&app),
            Action::Note => {
                output::open_note(&app);
                Ok(())
            }
        };
    });
}

pub fn register(app: &AppHandle) -> Vec<String> {
    let manager = app.global_shortcut();
    let _ = manager.unregister_all();
    let settings = settings::load(app);
    let bindings = [
        (
            "area",
            settings.shortcut_area,
            Action::Capture(CaptureMode::Area),
        ),
        ("screen", settings.shortcut_screen, Action::Screen),
        (
            "text",
            settings.shortcut_text,
            Action::Capture(CaptureMode::Text),
        ),
        (
            "scroll",
            settings.shortcut_scroll,
            Action::Capture(CaptureMode::Scroll),
        ),
        (
            "record",
            settings.shortcut_record,
            Action::Capture(CaptureMode::Record),
        ),
        ("note", settings.shortcut_note, Action::Note),
    ];
    let mut failed = Vec::new();
    for (name, accelerator, action) in bindings {
        if accelerator.trim().is_empty() {
            continue;
        }
        let handle = app.app_handle().clone();
        let result = manager.on_shortcut(accelerator.as_str(), move |_, _, event| {
            if event.state == ShortcutState::Pressed {
                run(&handle, action);
            }
        });
        if result.is_err() {
            failed.push(name.to_string());
        }
    }
    failed
}
