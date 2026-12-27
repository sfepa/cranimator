# Cranimator

A stop-motion capture studio for Windows, Linux and macOS (experimental), and in the browser as one HTML file.
Made for teaching animation. Free and open-source software under the GNU GPL v3 or later.

**Download:** [cranimator.gumroad.com](https://cranimator.gumroad.com/l/cranimator) — free, pay what you like if it helps you. The same files are in **Releases** on this page.

**Cameras:** webcams, phones (Android app or any phone in the browser) and, as a test, cameras on USB. Photo cameras checked so far: [CAMERAS.md](CAMERAS.md).

**How it was made.** Cranimator was built with AI assistance (vibe coding) and tested by hand on real shoots and in class. The goal: lower the barrier to stop-motion. Expect rough edges — please report what breaks in [Issues](https://github.com/sfepa/cranimator/issues).

## Download and run

Open **Releases** (right side of this page) and take the file for your computer from the latest version:

| File | What it is |
|---|---|
| `Cranimator-<version>-windows-portable.exe` | Windows, no installation: run it from any folder or a USB stick. Projects are kept in a `Cranimator-data` folder next to it. |
| `Cranimator-<version>-linux-x86_64.AppImage` | Linux, no installation: make it executable (`chmod +x`) and run. |
| `Cranimator-<version>-mac-universal.dmg` | macOS 13 or later, experimental: drag Cranimator to Applications. If macOS blocks it, open System Settings → Privacy & Security and click **Open Anyway**. |
| `Cranimator-<version>.html` | The browser version: open it in Chrome, Edge or Firefox. |
| `Cranimator-Camera-<version>.apk` | The phone camera app for Android (see below). |

Windows shows “Windows protected your PC” the first time, because the program is not signed: click **More info → Run anyway**.

In the desktop app every project lives in its own folder, saved as you work:

```
My film/
  My film.cranim                 the project file: scenes, timeline, settings
  sc01_cap/My_film_sc01_cap_0001.png …   every shot of scene 1
  sc01_import/…                  frames brought in with Import frames
  sc01_media/…                   sound, drawing layer, references
```

Copy or move the folder to take the project to another computer, and open the `.cranim` file there (**Project → Open project…**). The app itself keeps only small previews of the frames, to play them back fast. The Windows portable program keeps those previews and its settings in a `Cranimator-data` folder next to it; to do the same with the AppImage, create an empty `Cranimator-data` folder next to it.

## A phone as the camera

Two ways, both in **Project → Camera…**:

- **Browser page** — any phone (Android or iPhone): scan the QR code, nothing to install. Needs internet for pairing.
- **Cranimator Camera app** (Android 8+) — install the `.apk` (allow installing from this source when the phone asks). Open the app: it shows its address, for example `192.168.1.23`. Type it into Cranimator once; afterwards it reconnects by itself. No internet needed: the phone and the computer only have to be on the same Wi-Fi — or switch on the phone's hotspot and connect the computer to it. The app locks exposure, focus and white balance for real, which keeps frames from flickering.

Both have a **Capture** button on the phone; in the app the volume buttons and a Bluetooth selfie remote take a frame too.

The app's source is in `android/` (Kotlin, CameraX); GitHub Actions builds it (`.github/workflows/android.yml`).

## Main features

- Live camera view, capture with exposures ×1 ×2 ×3, onion skin, playback forwards and backwards
- Timeline with zoom, holds, In/Out, star marks with comments
- Reference layers (image sequences and video), audio track
- Guides: grids, masks, drawing layer with Bézier curves, Motion path with easing
- Keying soft proof, histogram
- Correct: stabilizer by registration marks, reduce flicker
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

## For developers

Read [AGENTS.md](AGENTS.md) (rules, build, checks, releases) and [ARCHITECTURE.md](ARCHITECTURE.md) (how the code is laid out) before changing anything. Checks: `node tests/syntax.js dist/Cranimator-*.html` and `python3 tests/smoke.py dist/Cranimator-*.html`.

## License

Copyright © 2026 Stepan Crani

Cranimator is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

Cranimator is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License in [LICENSE](LICENSE) for more details.

This applies to the whole repository: the desktop and browser program, the phone page and the Cranimator Camera app for Android. Third-party parts keep their own licences: Electron and PeerJS (MIT), AndroidX and CameraX (Apache 2.0), Java-WebSocket (MIT).
