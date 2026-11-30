use image::RgbaImage;

#[cfg(windows)]
pub fn recognize(image: &RgbaImage) -> Result<String, String> {
    use image::imageops::{FilterType, resize};
    use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::DataWriter;
    use windows::Win32::System::WinRT::{RO_INIT_MULTITHREADED, RoInitialize};

    unsafe {
        let _ = RoInitialize(RO_INIT_MULTITHREADED);
    }

    let max_side = OcrEngine::MaxImageDimension().unwrap_or(10_000);
    let factor = if image.width().max(image.height()) * 2 <= max_side.min(4000) {
        2
    } else {
        1
    };
    let source = if factor > 1 {
        resize(
            image,
            image.width() * factor,
            image.height() * factor,
            FilterType::CatmullRom,
        )
    } else {
        image.clone()
    };

    let mut bgra = source.into_raw();
    for pixel in bgra.chunks_exact_mut(4) {
        pixel.swap(0, 2);
    }
    let (width, height) = (image.width() * factor, image.height() * factor);

    let run = || -> windows::core::Result<String> {
        let writer = DataWriter::new()?;
        writer.WriteBytes(&bgra)?;
        let buffer = writer.DetachBuffer()?;
        let bitmap = SoftwareBitmap::CreateCopyWithAlphaFromBuffer(
            &buffer,
            BitmapPixelFormat::Bgra8,
            width as i32,
            height as i32,
            BitmapAlphaMode::Premultiplied,
        )?;
        let engine = OcrEngine::TryCreateFromUserProfileLanguages()?;
        let result = engine.RecognizeAsync(&bitmap)?.join()?;
        let mut lines = Vec::new();
        for line in result.Lines()? {
            lines.push(line.Text()?.to_string());
        }
        Ok(lines.join("\n"))
    };
    run().map_err(|e| e.message().to_string())
}

#[cfg(not(windows))]
pub fn recognize(_image: &RgbaImage) -> Result<String, String> {
    Err("El reconocimiento de texto por ahora solo está disponible en Windows".into())
}
