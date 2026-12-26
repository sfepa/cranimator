# Rules for anyone changing Cranimator

This file is for developers and AI coding agents (Claude, Codex, Copilot and others). Read it before changing anything; read [ARCHITECTURE.md](ARCHITECTURE.md) before changing code you have not touched before.

## What this repository is

- `src/` — the program: one web app split into parts. `build.py` joins them into one file, `dist/Cranimator-<version>.html`. That one HTML file is the browser version and the inside of the desktop app.
- `desktop/` — the desktop app (Electron) around that HTML file: Windows portable, Linux AppImage, macOS dmg (experimental). `desktop/dslr.js` is the camera-on-USB bridge (gphoto2), only in the `dslr` branch for now.
- `android/` — Cranimator Camera, the Android phone app (Kotlin, CameraX).
- `phone/` — the browser page a phone opens to be a camera (hosted on Netlify).
- `tests/` — checks to run after every change (see below).
- `tools/` — small helper pages and scripts.

## Build

```
python3 build.py            # → dist/Cranimator-<version>.html
```

`src/index.html` lists the parts with `<!-- @include path -->` lines; `build.py` replaces each line with the file. Do not edit `dist/`: it is rebuilt.

The desktop app is built by GitHub Actions (`.github/workflows/build.yml`) on every push to `main`; to build it yourself, copy the HTML to `desktop/app/index.html`, copy an icon to `desktop/build/icon.png`, then `npm install && npx electron-builder` in `desktop/`.

## Checks after every change

Run all of them; do not push if one fails.

```
python3 build.py
node tests/syntax.js dist/Cranimator-*.html      # every <script> compiles, no straight apostrophes in version notes
python3 tests/smoke.py dist/Cranimator-*.html    # loads the app in Chrome with a fake camera: no errors, capture works
```

`tests/smoke.py` needs Python Playwright (`pip install playwright`) and Chrome or Chromium; set `CHROME=/path/to/chrome` if it is not at `/usr/bin/google-chrome`.

Change user-facing behaviour → check it in the browser yourself too. A test that passes says the app loads and captures; it does not say your feature looks right.

## Versions and notes

Every change a user can notice gets a line in two places, in the same words:

1. `src/js/00v-version.js` — `VERSION` and the top entry of `BUILDS` (shown in the app under About → Version history).
2. `CHANGELOG.md` — the section for that version (used as the release notes).

Rules for the note text: plain English, what the user sees, not how it was done. Use typographic apostrophes (’) in `BUILDS`: a straight `'` breaks the string. One version number per release; changes after a release start the next number.

## Branches and releases

- Work in `dev`. Larger experiments get their own branch from `dev` (for example `dslr`) and are merged into `dev` when they work.
- A release is a pull request `dev` → `main`, merged with **Create a merge commit** (not squash, not rebase), so `dev` stays in step with `main`. Merging into `main` builds and publishes the release by itself.
- Never merge into `main` without the owner’s approval.
- Workflow files (`.github/workflows/`) are changed by the owner; propose changes as text.

## Things that must not happen

- Secrets in the repository: the Android keystore (`ANDROID_KEYSTORE_B64`) and its passwords (`ANDROID_KS_PASS`, `ANDROID_KEY_PASS`) live only in GitHub secrets.
- Changing the messages between Cranimator and the phone app without raising `CAM_PROTO` (in `src/js/16p-phone.js`) and the app’s own number: an old app must be told it is old.
- Renaming storage: the browser database is called `stopframe` and settings live under `sf.set` in localStorage. They carry an old name on purpose; renaming them loses everyone’s projects.
- Breaking old project files: `.cranim` files and project folders from earlier versions must still open.
- Adding a server, an account, telemetry or anything that sends the user’s pictures anywhere. The phone link (PeerJS signalling) is the only outside service, and it only pairs devices.
- New runtime dependencies in the HTML app. It is one self-contained file that must work offline from disk.

## Style

- Keep the existing style: compact JavaScript, small functions, a short comment above anything that is not obvious, saying why.
- English in the interface, the code and the notes. Sentence case for labels.
- Buttons in the Tools tabs: an icon from `src/html/icons.svg.html` (same line width as the rest); remove / delete / clear is the trash icon, icon only.
- Test with a phone app older than your change if you touch the phone link.

## Licence

GNU GPL v3 or later. Copyright © 2026 Stepan Crani. Contributions are accepted under the same licence.
