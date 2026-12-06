use std::io::Cursor;
use std::path::PathBuf;

use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, ImageFormat as Codec, RgbaImage};
use tauri::image::Image;
use tauri::{
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, Runtime, WebviewUrl,
    WebviewWindowBuilder,
};
use tauri_plugin_clipboard_manager::ClipboardExt;

use crate::settings::{self, ImageFormat};
use crate::state::{AppState, StashItem, ToastPayload};

/// Área del monitor (x, y, ancho, alto) en píxeles físicos.
pub type Area = (i32, i32, u32, u32);

pub fn toast<R: Runtime>(
    app: &AppHandle<R>,
    kind: &str,
    detail: Option<String>,
    area: Option<Area>,
) {
    let state = app.state::<AppState>();
    let payload = ToastPayload {
        id: state.next_id(),
        kind: kind.into(),
        detail,
    };
    *state.toast.lock().unwrap() = Some(payload.clone());

    let window = match app.get_webview_window("toast") {
        Some(window) => window,
        None => match WebviewWindowBuilder::new(
            app,
            "toast",
            WebviewUrl::App("index.html?view=toast".into()),
        )
        .title("Captu")
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .focused(false)
        .focusable(false)
        .inner_size(420.0, 96.0)
        .visible(false)
        .build()
        {
            Ok(window) => window,
            Err(_) => return,
        },
    };

    let area = area.or_else(|| {
        let monitor = app.primary_monitor().ok().flatten()?;
        let (p, s) = (monitor.position(), monitor.size());
        Some((p.x, p.y, s.width, s.height))
    });
    if let Some((x, y, width, _)) = area {
        let scale = window.scale_factor().unwrap_or(1.0);
        let w = (420.0 * scale) as i32;
        let _ = window.set_position(PhysicalPosition::new(
            x + width as i32 / 2 - w / 2,
            y + (16.0 * scale) as i32,
        ));
    }
    let _ = window.show();
    let _ = app.emit_to("toast", "toast", payload);
}

pub fn copy_image<R: Runtime>(app: &AppHandle<R>, image: &RgbaImage) -> Result<(), String> {
    let data = Image::new(image.as_raw(), image.width(), image.height());
    app.clipboard()
        .write_image(&data)
        .map_err(|e| e.to_string())
}

pub fn encode(image: &RgbaImage, format: ImageFormat) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    match format {
        ImageFormat::Png => image
            .write_to(&mut Cursor::new(&mut bytes), Codec::Png)
            .map_err(|e| e.to_string())?,
        ImageFormat::Jpg => {
            let rgb = DynamicImage::ImageRgba8(image.clone()).to_rgb8();
            JpegEncoder::new_with_quality(&mut bytes, 92)
                .encode_image(&rgb)
                .map_err(|e| e.to_string())?
        }
    }
    Ok(bytes)
}

fn unique_path(folder: &std::path::Path, stem: &str, ext: &str) -> PathBuf {
    let mut path = folder.join(format!("{stem}.{ext}"));
    let mut n = 2;
    while path.exists() {
        path = folder.join(format!("{stem} ({n}).{ext}"));
        n += 1;
    }
    path
}

/// "Informe.docx - Word" queda "Informe.docx"; sin caracteres que Windows no acepta.
pub fn name_from_title(title: &str) -> Option<String> {
    let first = title.split(" - ").next().unwrap_or(title);
    let first = first.split(" — ").next().unwrap_or(first);
    let clean: String = first
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => ' ',
            c if c.is_control() => ' ',
            c => c,
        })
        .collect();
    let words = clean.split_whitespace().collect::<Vec<_>>().join(" ");
    let short: String = words.chars().take(60).collect();
    let short = short.trim_end_matches(['.', ' ']).to_string();
    (!short.is_empty() && short != "Program Manager").then_some(short)
}

/// Ruta libre en la carpeta de capturas: "Nombre de la ventana AAAA-MM-DD HH.MM.SS.ext".
pub fn new_file_path<R: Runtime>(
    app: &AppHandle<R>,
    title: Option<&str>,
    ext: &str,
) -> Result<PathBuf, String> {
    let settings = settings::load(app);
    let folder = settings::output_folder(app, &settings);
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let name = title
        .and_then(name_from_title)
        .unwrap_or_else(|| "Captu".into());
    let stem = format!(
        "{name} {}",
        chrono::Local::now().format("%Y-%m-%d %H.%M.%S")
    );
    Ok(unique_path(&folder, &stem, ext))
}

pub fn save_image<R: Runtime>(
    app: &AppHandle<R>,
    image: &RgbaImage,
    title: Option<&str>,
) -> Result<PathBuf, String> {
    let format = settings::load(app).format;
    let ext = match format {
        ImageFormat::Png => "png",
        ImageFormat::Jpg => "jpg",
    };
    let path = new_file_path(app, title, ext)?;
    std::fs::write(&path, encode(image, format)?).map_err(|e| e.to_string())?;
    Ok(path)
}

pub fn shutter<R: Runtime>(app: &AppHandle<R>) {
    if settings::load(app).sound {
        let _ = app.emit_to("main", "shutter", ());
    }
}

pub fn open_pin<R: Runtime>(
    app: &AppHandle<R>,
    image: RgbaImage,
    position: PhysicalPosition<i32>,
    scale: f32,
) -> Result<(), String> {
    let state = app.state::<AppState>();
    let id = state.next_id();
    let size = LogicalSize::new(
        image.width() as f64 / scale as f64,
        image.height() as f64 / scale as f64,
    );
    state.pins.lock().unwrap().insert(id, image);
    let window = WebviewWindowBuilder::new(
        app,
        format!("pin-{id}"),
        WebviewUrl::App(format!("index.html?view=pin&id={id}").into()),
    )
    .title("Captu")
    .decorations(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(false)
    .shadow(true)
    .visible(false)
    .inner_size(size.width, size.height)
    .build()
    .map_err(|e| e.to_string())?;
    let _ = window.set_position(position);
    let _ = window.show();
    let _ = window.set_focus();
    Ok(())
}

pub fn stash_capture<R: Runtime>(app: &AppHandle<R>, image: RgbaImage) {
    push_stash(app, Some(image), String::new());
}

pub fn stash_count<R: Runtime>(app: &AppHandle<R>) -> usize {
    app.state::<AppState>().stash.lock().unwrap().len()
}

pub fn push_stash<R: Runtime>(app: &AppHandle<R>, image: Option<RgbaImage>, note: String) {
    let state = app.state::<AppState>();
    let item = StashItem {
        id: state.next_id(),
        created: chrono::Local::now().timestamp_millis(),
        image,
        note,
    };
    crate::stash::store_image(app, &item);
    state.stash.lock().unwrap().push(item);
    crate::stash::trim(app);
    crate::stash::save_index(app);
    let _ = app.emit("stash-changed", ());
}

pub fn show_stash<R: Runtime>(app: &AppHandle<R>) {
    let title = if settings::is_spanish(&settings::load(app)) {
        "Baúl"
    } else {
        "Stash"
    };
    let window = match app.get_webview_window("stash") {
        Some(window) => window,
        None => match WebviewWindowBuilder::new(
            app,
            "stash",
            WebviewUrl::App("index.html?view=stash".into()),
        )
        .title(title)
        .inner_size(400.0, 600.0)
        .min_inner_size(340.0, 380.0)
        .always_on_top(true)
        .visible(false)
        .build()
        {
            Ok(window) => window,
            Err(_) => return,
        },
    };
    let _ = window.set_title(title);
    let _ = window.show();
    let _ = window.set_focus();
}

pub fn open_note<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("note") {
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    let Ok(window) =
        WebviewWindowBuilder::new(app, "note", WebviewUrl::App("index.html?view=note".into()))
            .title("Captu")
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .shadow(true)
            .inner_size(340.0, 220.0)
            .visible(false)
            .build()
    else {
        return;
    };
    if let Ok(cursor) = app.cursor_position() {
        let scale = window.scale_factor().unwrap_or(1.0);
        let _ = window.set_position(PhysicalPosition::new(
            cursor.x as i32 - (170.0 * scale) as i32,
            cursor.y as i32 - (40.0 * scale) as i32,
        ));
    }
    let _ = window.show();
    let _ = window.set_focus();
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    #[test]
    fn a_second_save_in_the_same_second_keeps_both_files() {
        let folder = std::env::temp_dir().join(format!("captu-test-save-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        std::fs::create_dir_all(&folder).unwrap();

        let first = unique_path(&folder, "Captu", "png");
        std::fs::write(&first, b"1").unwrap();
        let second = unique_path(&folder, "Captu", "png");
        std::fs::write(&second, b"2").unwrap();
        let third = unique_path(&folder, "Captu", "png");

        assert_eq!(first.file_name().unwrap(), "Captu.png");
        assert_eq!(second.file_name().unwrap(), "Captu (2).png");
        assert_eq!(third.file_name().unwrap(), "Captu (3).png");
        let _ = std::fs::remove_dir_all(folder);
    }

    #[test]
    fn names_files_after_the_window() {
        assert_eq!(
            name_from_title("Informe.docx - Word").as_deref(),
            Some("Informe.docx")
        );
        assert_eq!(name_from_title("Descargas").as_deref(), Some("Descargas"));
        assert_eq!(
            name_from_title("Precios: 2026 | Hoja").as_deref(),
            Some("Precios 2026 Hoja")
        );
        assert_eq!(name_from_title("  ...  "), None);
        assert_eq!(name_from_title("Program Manager"), None);
        assert_eq!(name_from_title(&"a".repeat(90)).map(|n| n.len()), Some(60));
    }

    #[test]
    fn encodes_png_and_jpg_at_the_same_size() {
        let image = RgbaImage::from_pixel(8, 6, Rgba([22, 22, 29, 255]));
        for format in [ImageFormat::Png, ImageFormat::Jpg] {
            let bytes = encode(&image, format).unwrap();
            let decoded = image::load_from_memory(&bytes).unwrap();
            assert_eq!((decoded.width(), decoded.height()), (8, 6));
        }
    }
}
