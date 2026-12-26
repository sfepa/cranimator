# How Cranimator is built

A map for finding your way in the code. Rules for changing it are in [AGENTS.md](AGENTS.md).

## One page, three ways to run it

Cranimator is a single web page with no server and no libraries: everything, including the ZIP writer, the MP4 muxer and the QR code generator, is in `src/`. It runs:

1. **In the browser** — open `Cranimator-<version>.html` from disk in Chrome, Edge or Firefox. Projects live in the browser’s storage (IndexedDB); Chrome and Edge can also keep a project in a folder on disk.
2. **In the desktop app** — `desktop/main.js` (Electron) opens the same page in its own window and gives it a small set of extra powers through `desktop/preload.js` (`window.crDesktop`): files and folders on disk, keeping the computer awake, the camera on USB. In the desktop app every project is a folder (see below).
3. **With a phone as the camera** — either the Cranimator Camera app (`android/`) over Wi-Fi, or the browser page in `phone/` paired by a QR code over WebRTC.

## The parts of `src/`

`src/index.html` is the skeleton; `build.py` pastes the parts in at the `@include` lines, in this order.

| File | What it holds |
| --- | --- |
| `css/styles.css`, `css/phone.css` | All styles. Colours are CSS variables in `:root` at the top of `styles.css`. |
| `html/1-workspace.html` | The main window: view, side panel with the Tools tabs, timeline, bottom bar. |
| `html/2-dialogs.html` | Dialogs: start window, Camera, Export, Project settings, About and others. |
| `html/icons.svg.html` | The icon set (`<symbol id="i-…">`), line icons on a 24 px grid. |
| `js/00-core.js` | Helpers (`$`, `$$`, `uid`) and the shared DOM references. |
| `js/00v-version.js` | `VERSION` and `BUILDS`, the version history. |
| `js/01-ui-settings-db.js` | Toasts, the `ask()` dialog, progress; settings `SET`; the database `DB`; view state `S`. |
| `js/02-cache-settings-ui.js` | Image cache for frames and thumbnails; settings controls (`data-set` attributes bind to `SET`). |
| `js/03-camera.js` | Webcam: start, resolution, focus, white balance, exposure, orientation. |
| `js/04-view.js` | Drawing the view: live picture, onion skin, zoom (Camera / Project / 1:1 / Custom), the picture’s top-left line. |
| `js/05-proof-icons-panels.js` | Soft proof (WebGL), icons on buttons, side panel behaviour. |
| `js/06-histogram-ruler.js` | Histogram and rulers. |
| `js/07-references.js` | Reference layers: images, image sequences, video. |
| `js/08-capture-playback-audio.js` | Capture, time-lapse, playback `P`, sound. |
| `js/09-scenes-projects.js` | Scenes and projects: create, open, rename, delete; the start window list. |
| `js/10-timeline-marks.js` | Timeline drawing, thumbnails, marks. |
| `js/11-navigation-xsheet.js` | Moving between frames, editing (copy, paste, hold, delete), the X-sheet. |
| `js/12-drawing.js`, `js/13-motion-path.js` | Drawing layer; motion paths with easing. |
| `js/14-zip.js`, `js/15-mp4-mov.js` | ZIP writer; MP4 / MOV muxer (H.264 from WebCodecs, AAC). |
| `js/16-import-export.js` | Import frames, export video and image sequences, project files (`.cranim`). |
| `js/16b-brand.js` | The “cr” wordmark lines. |
| `js/16d-desktop.js` | Desktop app only: project folders on disk; camera on USB (in the `dslr` branch). |
| `js/16f-viewer.js` | Full-resolution frame viewer. |
| `js/16k-deflicker.js`, `js/16s-stabilize.js` | Flicker reduction; stabilisation by registration marks. |
| `js/16p-phone.js`, `js/16q-qr.js` | Phone as a camera (browser page and app); QR codes. |
| `js/16v-save.js` | Save project as. |
| `js/17-keyboard.js` | Keyboard shortcuts. |
| `js/18-start.js` | Start-up and clean-up of unused frames. |

All parts share one script scope: a function defined in one file is visible in the others.

## State

| Name | What it is | Where it is kept |
| --- | --- | --- |
| `SET` | Settings of the program (camera, export, interface) | localStorage `sf.set` |
| `PR` | The open project: name, frame size (`res`), fps, scenes, per-project view settings (`PR.view`, see `PVIEW`) | DB store `projects` |
| `SC` | The open scene: frames, marks, references, sound, stabilisation | DB store `scenes` |
| `S` | View state: position, selection, zoom, tool | memory |
| `P` | Playback | memory |
| `PH` | The link to a phone or a camera on USB: connected, label, settings, pending shots | memory |

A frame in a scene is `{id, hold, note, src}`; its pictures are in the DB store `blobs` under the frame id: `png` (the full frame), `prev` (a screen-size preview), `thumb` (timeline size), `w`, `h`. Other blobs: `audio:<scene>`, `draw:<scene>` (drawing layer), `rv:<scene>:<layer>` (reference video), `rs:<scene>:<layer>:<n>` (reference sequence frames).

## Project files

- **Browser:** *Save project* writes a `.cranim` file, which is a ZIP: `project.json`, the scenes, frame PNGs and media.
- **Desktop app:** each project is a folder, saved as you work:

```
My film/
  My film.cranim            text file (JSON, format "folder"): scenes, timeline, settings
  sc01_cap/…png             every shot of scene 1
  sc01_import/…             frames brought in with Import frames
  sc01_media/…              sound, drawing layer, references
```

The browser version opens such a folder too (it asks for the folder, since it cannot read the neighbours of one chosen file).

## Phone and camera link

The desktop page and the Cranimator Camera app talk over a WebSocket (the app listens on port 8765). Text messages are JSON with a `t` field; binary messages start with one byte: `1` = a live-view JPEG frame, `2` = a piece of a full photo.

- App → Cranimator: `hello` (label, caps, settings, `proto`), `settings`, `photo` / binary pieces / `photo-end`, `photo-error`, `taken`, `capture` (the phone’s own button), `battery`, `focused`.
- Cranimator → app: `shoot`, `photoRes`, `quality`, `res`, `hires`, `focus`, `focusLock`, `wb`, `wbPick`, `set`, `reset`, `onion`, `onionOp`, `bye`.
- `CAM_PROTO` (now 6) is the version of this language; both sides send theirs, and the page warns when they differ.

The browser phone page uses the same messages over a WebRTC data channel, paired through PeerJS.

The camera on USB (`desktop/dslr.js`, `dslr` branch) runs `gphoto2` and a local WebSocket server that speaks this same language, so the page treats it like the phone app.

## Builds

`.github/workflows/build.yml` on every push to `main`: builds the HTML, then the desktop app on Windows, Linux and macOS, and publishes a release `v<version>` with the CHANGELOG section as notes. `.github/workflows/android.yml` builds the phone app and attaches it to the same release. Runs started by hand from another branch only keep their files under Actions → Artifacts.
