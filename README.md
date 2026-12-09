# Cranimator

*(formerly Holdframe)*

A stop-motion capture studio that runs in the browser — one HTML file, no installation.
Made for teaching animation; not a commercial product.

## Download and run

1. Open **Releases** (right side of this page) and download `Cranimator-<version>.html` from the latest version.
2. Open it in Google Chrome or Microsoft Edge (desktop).
3. Allow camera access, create a project and start shooting.

Your projects are kept in the browser. Use **Project → Save project as…** to keep a `.cranim` copy on disk (older `.hfproj` and `.holdframe.zip` files still open).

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

`python3 build.py` joins the parts into `dist/Cranimator-<version>.html`.
On every push to `main`, GitHub Actions builds the file and publishes it in **Releases** as `v<version>`.

## Planned

- Desktop versions for Windows, macOS and Linux (the browser version stays)
- Phone as a camera with full-resolution photos (companion apps for Android and iOS)
