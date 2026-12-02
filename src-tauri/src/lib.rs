mod capture;
mod commands;
mod ocr;
mod output;
mod printscreen;
mod protocol;
mod scroll;
mod settings;
mod shortcuts;
mod stash;
mod state;
mod store;
mod tray;

use tauri::{Manager, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_settings(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--hidden"]),
        ))
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .manage(state::AppState::default())
        .register_asynchronous_uri_scheme_protocol("captu", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            std::thread::spawn(move || responder.respond(protocol::handle(&app, &request)));
        })
        .invoke_handler(tauri::generate_handler![
            commands::overlay_session,
            commands::overlay_ready,
            commands::start_capture,
            commands::cancel_capture,
            commands::finish_capture,
            commands::capture_screen,
            commands::stash_list,
            commands::stash_action,
            commands::stash_set_note,
            commands::stash_add_note,
            commands::stash_save_all,
            commands::stash_clear,
            commands::open_note,
            commands::close_note,
            commands::pin_close,
            commands::output_folder,
            commands::open_stash,
            commands::toast_current,
            commands::open_output_folder,
            printscreen::set_printscreen,
            printscreen::open_installed_apps,
            printscreen::screenshot_apps,
            printscreen::printscreen_status,
            printscreen::open_printscreen_settings,
            commands::reveal_last_saved,
            commands::main_ready,
            commands::toast_hide,
            commands::show_toast,
            commands::apply_settings,
            commands::start_scroll,
            commands::stop_scroll,
            store::distribution,
            store::autostart_enabled,
            store::set_autostart,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            stash::load(&handle);
            tray::create(&handle)?;
            shortcuts::register(&handle);
            capture::prewarm_overlays(&handle);
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" || window.label() == "stash" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                    if window.label() == "main" {
                        tray::hint_once(window.app_handle());
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar Captu");
}
