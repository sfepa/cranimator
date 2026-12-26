// Cranimator desktop: the same one-file app, in its own window, with its own Chromium.
const { app, BrowserWindow, session, shell, ipcMain, dialog, Menu, systemPreferences, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');
const dslr = require('./dslr');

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

// time-lapse: keep the system and the display awake until the page says it is done
let awakeId = null;
ipcMain.handle('cr:keepAwake', (e, on) => {
  if (on && awakeId === null) awakeId = powerSaveBlocker.start('prevent-display-sleep');
  if (!on && awakeId !== null) { powerSaveBlocker.stop(awakeId); awakeId = null; }
  return awakeId !== null;
});
// a camera on USB through gphoto2 (Linux, macOS)
ipcMain.handle('cr:dslr', (e, cmd) => dslr.handle(cmd));
app.on('before-quit', () => { dslr.stop(); });
ipcMain.handle('cr:info', () => ({ version: app.getVersion(), dataDir: app.getPath('userData'), portable: !!PORTABLE, platform: process.platform, docs: app.getPath('documents') }));
ipcMain.handle('cr:openData', () => shell.openPath(app.getPath('userData')));
ipcMain.handle('cr:openPath', (e, p) => (typeof p === 'string' && path.isAbsolute(p)) ? shell.openPath(p) : null);

/* Files of a project: always inside the project folder the person chose. */
const fsp = fs.promises;
function inside(base, rel) {
  if (typeof base !== 'string' || !path.isAbsolute(base)) throw new Error('no project folder');
  const b = path.resolve(base), p = path.resolve(b, rel || '.');
  if (p !== b && !p.startsWith(b + path.sep)) throw new Error('outside the project folder');
  return p;
}
ipcMain.handle('cr:fs', async (e, op, base, rel, data) => {
  const p = inside(base, rel);
  switch (op) {
    case 'write': {
      await fsp.mkdir(path.dirname(p), { recursive: true });
      const tmp = p + '.part';
      await fsp.writeFile(tmp, typeof data === 'string' ? data : Buffer.from(data));
      await fsp.rename(tmp, p);
      return true;
    }
    case 'read': try { const b = await fsp.readFile(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } catch (err) { return null; }
    case 'exists': return fs.existsSync(p);
    case 'list': try { return (await fsp.readdir(p, { withFileTypes: true })).map(d => ({ name: d.name, dir: d.isDirectory() })); } catch (err) { return null; }
    case 'mkdir': await fsp.mkdir(p, { recursive: true }); return true;
    case 'remove': try { if ((await fsp.stat(p)).isFile()) await fsp.unlink(p); } catch (err) {} return true;
    default: throw new Error('unknown operation');
  }
});

/* Dialogs. Tests answer them through a file named in CRANIMATOR_TEST_ANSWER. */
function testAnswer() { const f = process.env.CRANIMATOR_TEST_ANSWER; if (!f) return undefined; try { const a = fs.readFileSync(f, 'utf8').trim(); return a || null; } catch (err) { return null; } }
ipcMain.handle('cr:pickFolder', async (e, title, def) => {
  const t = testAnswer(); if (t !== undefined) return t;
  const r = await dialog.showOpenDialog(win, { title, defaultPath: def, properties: ['openDirectory', 'createDirectory', 'promptToCreate'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('cr:pickProject', async (e, def) => {
  const t = testAnswer(); if (t !== undefined) return t;
  const r = await dialog.showOpenDialog(win, { title: 'Open project', defaultPath: def, properties: ['openFile'], filters: [{ name: 'Cranimator project', extensions: ['cranim', 'zip'] }] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('cr:readFile', async (e, p) => {
  if (typeof p !== 'string' || !path.isAbsolute(p) || !/\.(cranim|zip)$/i.test(p)) return null;
  try { const b = await fsp.readFile(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } catch (err) { return null; }
});

app.whenReady().then(() => {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(ALLOW.has(perm)));
  ses.setPermissionCheckHandler((wc, perm) => ALLOW.has(perm));
  ses.setDevicePermissionHandler(() => true);
  if (process.platform === 'darwin') {
    // macOS keeps one menu for the whole app: without it Cmd+Q, Cmd+H and copy/paste in text fields stop working
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
    // ask for the camera once, at the first start
    try { if (systemPreferences.getMediaAccessStatus('camera') === 'not-determined') systemPreferences.askForMediaAccess('camera').catch(() => {}); } catch (err) {}
  }
  createWindow();
});
app.on('window-all-closed', () => app.quit());
app.on('activate', () => { if (!win && app.isReady()) createWindow(); });
