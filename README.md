<p align="center">
  <img src="assets/brand/captu-logo-light.svg" alt="Captu" height="56">
</p>

<p align="center">
  Screen capture and markup for Windows. Free and open source.<br>
  <a href="README.es.md">Leer en español</a>
</p>

## What it does

Captu lives in the system tray. Press a shortcut, select part of the screen, mark
it up and copy it. That is the whole idea.

- **Capture an area, a window or the full screen.** Hover a window to highlight
  it and click to capture all of it.
- **Precise selection.** Full-screen guides, a magnifier with the pixel position
  and color, the selection size in pixels, and arrow keys for one-pixel moves.
- **Markup.** Rectangle, ellipse, line, arrow, pen, blur, text and step numbers,
  in any color and three stroke sizes, and shapes can be filled. Pick the color from a palette or straight
  from the capture. Everything you draw can be selected, moved, resized,
  recolored or deleted, and text can be edited with a double click.
- **Color picker.** Press C while selecting to copy the color under the cursor.
- **Stash.** Take several captures in a row without stopping, add a note to
  each one, then copy, save or pin them from one place. The stash is still
  there after a restart.
- **Quick note.** A shortcut opens a small floating note. Write it down and it
  goes to the stash.
- **Pin to screen.** Keep a capture floating on top of everything. Resize it with
  the mouse wheel, close it with Esc or a double click.
- **Copy text (OCR).** Select a region and the text goes to your clipboard. It
  uses the OCR engine built into Windows, nothing leaves your computer.
- **Scrolling capture.** Select an area that scrolls and Captu stitches the whole
  page into one image. Experimental.
- **Record GIF.** Select an area and record up to 30 seconds. The GIF is saved in your
  captures folder, ready to drop into a chat or a ticket.
- **Light and dark.** Follows Windows or stays in the one you pick.

## Privacy

Captu doesn't connect to anything except to check for updates on GitHub. There
are no accounts, analytics or telemetry. Captures you save go to the folder you
choose, the stash lives in `%APPDATA%\ar.tinystudio.captu`, and text
recognition runs on your computer. See [SECURITY.md](SECURITY.md) for details.

## Shortcuts

| Action | Default |
| --- | --- |
| Capture area | Ctrl + Alt + A |
| Capture screen to file | Ctrl + Alt + P |
| Capture text | Ctrl + Alt + T |
| Scrolling capture | Ctrl + Alt + D |
| Record GIF | Ctrl + Alt + G |
| Quick note | Ctrl + Alt + N |

All of them can be changed in Settings. You can also have the Print Screen key
open Captu instead of the Windows Snipping Tool (Settings → Shortcuts).

Inside capture mode:

| Key | Action |
| --- | --- |
| Enter or Ctrl + C | Copy |
| Ctrl + S | Save to file |
| Q | Send to stash |
| G | Record a GIF of the selection |
| R E L A P B T N | Rectangle, ellipse, line, arrow, pen, blur, text, step |
| Shift while drawing | Square shapes and 45° lines |
| Delete | Delete the selected shape |
| Ctrl + Z | Undo |
| Right click | Start over |
| Esc | Cancel |

## Install

Download the installer from [Releases](https://github.com/Tiny-Studio-AR/captu/releases).

The installer is not code signed yet, so Windows SmartScreen will show a warning
the first time. Click "More info" and then "Run anyway". Signing is on our list.

To check that the file is the original, compare its SHA-256 with the one in
`SHA256SUMS.txt` on the same release:

```powershell
Get-FileHash .\Captu_0.1.0_x64-setup.exe
```

Captu updates itself: when a new version is out you'll see a notice, and one
click installs it.

Captu currently targets Windows 10 and 11. macOS and Linux builds are on the way
but not tested yet.

## Build from source

You need Node.js 22 or newer, Rust (stable) and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/) for Windows.

```sh
npm install
npm run tauri dev
```

To build the installer:

```sh
npm run tauri build
```

The project is Tauri 2 with React and TypeScript. The native side (capture,
tray, shortcuts, OCR, scrolling) is in `src-tauri/src`. The interface follows
atomic design in `src/ui`, and each window lives in `src/windows`.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md)
first.

## License

Captu is released under the [Apache 2.0 license](LICENSE). If you redistribute
it or build on it, keep the [NOTICE](NOTICE) file with the credit to Tiny Studio.
The name and logo are not part of the license, see [TRADEMARKS.md](TRADEMARKS.md).

---

Designed and developed by [Tiny Studio](https://tinystudioar.com), a design and
development studio from Argentina.
