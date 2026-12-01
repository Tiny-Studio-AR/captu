//! La versión de Microsoft Store corre empaquetada (MSIX): se actualiza desde la
//! Store y arranca con Windows por una tarea de inicio declarada en el paquete.

use tauri::AppHandle;

#[cfg(windows)]
const STARTUP_TASK: &str = "CaptuStartup";

#[cfg(windows)]
pub fn is_packaged() -> bool {
    windows::ApplicationModel::Package::Current().is_ok()
}

#[cfg(not(windows))]
pub fn is_packaged() -> bool {
    false
}

/// Arrancó solo con Windows: por el argumento del instalador o por la tarea de inicio del paquete.
pub fn started_by_system() -> bool {
    if std::env::args().any(|a| a == "--hidden") {
        return true;
    }
    #[cfg(windows)]
    if is_packaged() {
        use windows::ApplicationModel::Activation::ActivationKind;
        return windows::ApplicationModel::AppInstance::GetActivatedEventArgs()
            .and_then(|args| args.Kind())
            .map(|kind| kind == ActivationKind::StartupTask)
            .unwrap_or(false);
    }
    false
}

#[cfg(windows)]
fn startup_task() -> windows::core::Result<windows::ApplicationModel::StartupTask> {
    windows::ApplicationModel::StartupTask::GetAsync(&windows::core::HSTRING::from(STARTUP_TASK))?
        .join()
}

#[cfg(windows)]
fn is_on(state: windows::ApplicationModel::StartupTaskState) -> bool {
    use windows::ApplicationModel::StartupTaskState as State;
    state == State::Enabled || state == State::EnabledByPolicy
}

#[tauri::command]
pub async fn distribution() -> &'static str {
    if is_packaged() {
        "store"
    } else {
        "github"
    }
}

#[tauri::command]
pub async fn autostart_enabled(app: AppHandle) -> bool {
    #[cfg(windows)]
    if is_packaged() {
        return startup_task()
            .and_then(|task| task.State())
            .map(is_on)
            .unwrap_or(false);
    }
    use tauri_plugin_autostart::ManagerExt;
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
pub async fn set_autostart(app: AppHandle, enable: bool) -> Result<bool, String> {
    #[cfg(windows)]
    if is_packaged() {
        let task = startup_task().map_err(|e| e.to_string())?;
        let state = if enable {
            task.RequestEnableAsync().and_then(|op| op.join())
        } else {
            task.Disable().and_then(|_| task.State())
        };
        return state.map(is_on).map_err(|e| e.to_string());
    }
    use tauri_plugin_autostart::ManagerExt;
    let launcher = app.autolaunch();
    if enable {
        launcher.enable()
    } else {
        launcher.disable()
    }
    .map_err(|e| e.to_string())?;
    Ok(enable)
}
