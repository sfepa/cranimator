# Cranimator

*(formerly Holdframe)*

A stop-motion capture studio for Windows and Linux, and in the browser as one HTML file.
Made for teaching animation; not a commercial product.

## Download and run

Open **Releases** (right side of this page) and take the file for your computer from the latest version:

| File | What it is |
|---|---|
| `Cranimator-<version>-windows-portable.exe` | Windows, no installation: run it from any folder or a USB stick. Projects are kept in a `Cranimator-data` folder next to it. |
| `Cranimator-<version>-windows-setup.exe` | Windows installer (Start menu, desktop shortcut). |
| `Cranimator-<version>-linux-x86_64.AppImage` | Linux, no installation: make it executable (`chmod +x`) and run. |
| `Cranimator-<version>-linux-amd64.deb` | Linux installer for Ubuntu, Mint, Debian. |
| `Cranimator-<version>.html` | The browser version: open it in Chrome or Edge. |

Windows shows “Windows protected your PC” the first time, because the program is not signed: click **More info → Run anyway**.

The desktop app saves projects, frames and settings by itself (Project → Open data folder shows where). To make the AppImage or the installed app portable too, create an empty folder named `Cranimator-data` next to the program. **Project → Save project as…** writes a `.cranim` file to move a project to another computer (older `.hfproj` and `.holdframe.zip` files open too).

## Main features

- Live camera view, capture with exposures ×1 ×2 ×3, onion skin, playback forwards and backwards
- Timeline with zoom, holds, In/Out, star marks with comments, X-Sheet
- Reference layers (image sequences and video), audio track
- Guides: grids, masks, drawing layer with Bézier curves, Motion path with easing
- Keying soft proof, histogram
- Export to PNG sequence, MP4 and MOV (with sound)
- Double-click a frame to see it at full resolution
- A phone can be the camera (scan a QR code; see `phone/`)

See [CHANGELOG.md](CHANGELOG.md) for the version history.

## How the code is organised

The app is still delivered as one file, but the source is kept in parts so changes are easy to follow:

| Folder | What is inside |
|---|---|
| `src/index.html` | Page skeleton with `<!-- @include … -->` lines |
| `src/css/` | Styles |
| `src/html/` | Icons, workspace layout, dialogs |
| `src/js/` | Program code, in load order (camera, view, timeline, export …) |

`python3 build.py` joins the parts into `dist/Cranimator-<version>.html`. The desktop app (`desktop/`) is an Electron window around that same file.
On every push to `main`, GitHub Actions builds the file and publishes it in **Releases** as `v<version>`.

## Planned

- macOS desktop version
- Phone as a camera with full-resolution photos (companion apps for Android and iOS)
