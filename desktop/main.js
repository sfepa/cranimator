// Cranimator desktop: the same one-file app, in its own window, with its own Chromium.
const { app, BrowserWindow, session, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

/* Portable mode: keep everything (projects, frames, settings) next to the program.
   - Windows portable .exe: always (electron-builder sets PORTABLE_EXECUTABLE_DIR).
   - Any other build: when a folder named "Cranimator-data" sits next to the program (or the AppImage). */
function portableDir() {
  if (process.env.PORTABLE_EXECUTABLE_DIR) return path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'Cranimator-data');
  const near = [process.env.APPIMAGE && path.dirname(process.env.APPIMAGE), path.dirname(process.execPath)].filter(Boolean);
  for (const d of near) { const p = path.join(d, 'Cranimator-data'); if (fs.existsSync(p)) return p; }
  return null;
}
const PORTABLE = portableDir();
if (PORTABLE) { fs.mkdirSync(PORTABLE, { recursive: true }); app.setPath('userData', PORTABLE); }

// tests only: a fake camera
if (process.env.CRANIMATOR_FAKE_CAMERA) { app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('use-fake-ui-for-media-stream'); }

// one window at a time: two copies would write to the same storage
if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;
const ALLOW = new Set(['media', 'fullscreen', 'fileSystem', 'clipboard-sanitized-write', 'clipboard-read', 'pointerLock', 'window-management']);

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600,
    backgroundColor: '#16171b', title: 'Cranimator', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: false, backgroundThrottling: false }
  });
  win.removeMenu();
  win.maximize();
  win.loadFile(path.join(__dirname, 'app', 'index.html'));

  // links (the phone page, GitHub) open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); } });

  // F11 / F12 still useful on a desktop
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') { win.webContents.toggleDevTools(); e.preventDefault(); }
  });

  // let the page write its last changes before the window goes
  let closing = false;
  win.on('close', e => {
    if (closing) return;
    e.preventDefault(); closing = true;
    const done = () => { if (win && !win.isDestroyed()) win.destroy(); };
    const t = setTimeout(done, 4000);
    win.webContents.executeJavaScript('window.__crFlush?window.__crFlush():0', true).catch(() => {}).finally(() => { clearTimeout(t); done(); });
  });
  win.on('closed', () => { win = null; });
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

ipcMain.handle('cr:info', () => ({ version: app.getVersion(), dataDir: app.getPath('userData'), portable: !!PORTABLE, platform: process.platform }));
ipcMain.handle('cr:openData', () => shell.openPath(app.getPath('userData')));

app.whenReady().then(() => {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(ALLOW.has(perm)));
  ses.setPermissionCheckHandler((wc, perm) => ALLOW.has(perm));
  ses.setDevicePermissionHandler(() => true);
  createWindow();
});
app.on('window-all-closed', () => app.quit());
