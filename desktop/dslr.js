// A camera on USB (DSLR / mirrorless) through gphoto2, for Linux and macOS.
// It runs a small local server that speaks the same language as the Cranimator Camera phone app,
// so the page treats the camera like the app: live picture in, full photos on Capture.
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { WebSocketServer } = require('ws');

const PROTO = 6;
let srv = null, port = 0, client = null, live = null, liveWant = false, busy = false, label = 'Camera';
let log = [];
const note = s => { log.push(new Date().toISOString().slice(11, 19) + ' ' + s); if (log.length > 200) log.shift(); };

function run(args, ms = 30000) {
  return new Promise(res => {
    execFile('gphoto2', args, { timeout: ms, maxBuffer: 4 << 20 }, (err, out, errOut) => res({ err, out: String(out || ''), errOut: String(errOut || '') }));
  });
}

async function detect() {
  const r = await run(['--auto-detect'], 10000);
  if (r.err && r.err.code === 'ENOENT') return { ok: false, err: 'gphoto2 is not installed. On Linux: sudo pacman -S gphoto2 (Manjaro, Arch) or sudo apt install gphoto2 (Ubuntu, Mint). On macOS: brew install gphoto2.' };
  const lines = r.out.split('\n').slice(2).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return { ok: false, err: 'No camera found. Connect it by USB, switch it on, set USB to MTP/PTP in its menu, and close any program that opened it (a file manager may have).' };
  return { ok: true, label: lines[0].replace(/\s+usb:.*$/, '').trim() };
}

function send(o) { if (client && client.readyState === 1) client.send(JSON.stringify(o)); }

// live view: gphoto2 writes JPEG frames one after another; a frame ends where the next one starts
function startLive() {
  liveWant = true;
  if (live || busy || !client) return;
  note('live view on');
  const p = spawn('gphoto2', ['--capture-movie', '--stdout'], { stdio: ['ignore', 'pipe', 'pipe'] });
  live = p;
  let buf = Buffer.alloc(0);
  p.stdout.on('data', d => {
    buf = buf.length ? Buffer.concat([buf, d]) : d;
    for (;;) {
      const a = buf.indexOf(SOI);
      if (a < 0) { buf = Buffer.alloc(0); break; }
      const b = buf.indexOf(SOI, a + 3);
      if (b < 0) { if (a > 0) buf = buf.subarray(a); break; }
      const frame = buf.subarray(a, b);
      buf = buf.subarray(b);
      if (client && client.readyState === 1 && client.bufferedAmount < (1 << 20)) client.send(Buffer.concat([ONE, frame]));
    }
  });
  p.stderr.on('data', d => { const t = String(d).trim(); if (t && !/Capturing preview frames|Movie capture/i.test(t)) note('live: ' + t.slice(0, 300)); });
  p.on('exit', code => {
    note('live view off (' + code + ')');
    if (live === p) live = null;
    if (liveWant && client && !busy) setTimeout(startLive, 1500);
  });
}
const SOI = Buffer.from([0xff, 0xd8, 0xff]);
const ONE = Buffer.from([1]);
const TWO = Buffer.from([2]);

function stopLive() {
  liveWant = false;
  const p = live;
  if (!p) return Promise.resolve();
  return new Promise(res => {
    const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} }, 3000);
    p.once('exit', () => { clearTimeout(t); setTimeout(res, 800); });
    try { p.kill('SIGINT'); } catch (e) { clearTimeout(t); res(); }
  });
}

async function shoot(id) {
  if (busy) return send({ t: 'photo-error', id, msg: 'the camera is still busy with the last shot' });
  busy = true;
  const t0 = Date.now();
  let dir = null;
  // a slow camera (a compact Canon PowerShot) can take several seconds per shot with no live picture:
  // keep talking, or the page decides the camera is gone after 6 s of silence
  const keep = setInterval(() => send({ t: 'pong' }), 2000);
  try {
    await stopLive();
    // Nikon bodies (the D90 among them) refuse to shoot while live view is still up or the card is still being written:
    // switch live view off, and try again a few times when the camera says it cannot capture or is busy
    const vf = await run(['--set-config', 'viewfinder=0'], 8000);
    if (vf.err && !/not found|Not found/.test(vf.errOut)) note('viewfinder off: ' + (vf.errOut.trim().split('\n').pop() || vf.err.message));
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cranimator-shot-'));
    let r = null;
    for (let k = 1; k <= 3; k++) {
      r = await run(['--capture-image-and-download', '--force-overwrite', '--filename', path.join(dir, 'shot.%C')], 45000);
      if (fs.readdirSync(dir).length) break;
      const why = (r.errOut.trim().split('\n').filter(Boolean).pop() || (r.err && r.err.message) || 'no file').slice(0, 200);
      note(`shot try ${k}: ${why}`);
      if (k < 3 && /Could not capture|busy|Busy|I\/O|PTP/.test(why)) { await new Promise(z => setTimeout(z, 1200 * k)); continue; }
      break;
    }
    const files = fs.readdirSync(dir);
    const jpg = files.find(f => /\.jpe?g$/i.test(f));
    if (!jpg) {
      const raw = files.find(f => /\.(nef|cr2|cr3|arw|raf|orf|rw2|dng)$/i.test(f));
      const msg = raw ? 'the camera saves RAW only. Set Image quality to JPEG Fine, or RAW + JPEG, in the camera menu.'
        : /Could not capture/.test(r.errOut) ? 'the camera did not release the shutter. It may not be able to focus: switch the lens or the camera to manual focus (M) and focus by hand.'
        : 'the camera took no photo' + (r.errOut ? ': ' + r.errOut.trim().split('\n').pop() : (r.err ? ': ' + r.err.message : ''));
      note('shot failed: ' + msg);
      send({ t: 'photo-error', id, msg });
    } else {
      send({ t: 'taken', id });
      const data = fs.readFileSync(path.join(dir, jpg));
      send({ t: 'photo', id, size: data.length, mime: 'image/jpeg', ms: Date.now() - t0 });
      for (let i = 0; i < data.length; i += 256 * 1024) client && client.send(Buffer.concat([TWO, data.subarray(i, i + 256 * 1024)]));
      send({ t: 'photo-end', id });
      note('shot ' + jpg + ' ' + data.length + ' bytes in ' + (Date.now() - t0) + ' ms');
    }
  } catch (e) {
    note('shot error: ' + e.message);
    send({ t: 'photo-error', id, msg: e.message });
  } finally {
    clearInterval(keep);
    if (dir) try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    busy = false;
    if (client) startLive();
  }
}

async function start() {
  const d = await detect();
  if (!d.ok) { note(d.err); return d; }
  label = d.label;
  if (srv) return { ok: true, port, label };
  await new Promise((res, rej) => {
    srv = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    srv.once('listening', () => { port = srv.address().port; res(); });
    srv.once('error', rej);
  });
  srv.on('connection', ws => {
    if (client) { ws.close(4001, 'busy:Cranimator'); return; }
    client = ws;
    note('connected: ' + label);
    send({ t: 'hello', label, caps: {}, settings: {}, photo: null, photoSrc: 'photo', proto: PROTO });
    startLive();
    ws.on('message', (m, isBin) => {
      if (isBin) return;
      let o; try { o = JSON.parse(String(m)); } catch (e) { return; }
      if (o.t === 'ping') send({ t: 'pong' });
      else if (o.t === 'shoot') shoot(o.id);
      else if (o.t === 'bye') { try { ws.close(); } catch (e) {} }
    });
    ws.on('close', () => { if (client === ws) { client = null; stopLive(); note('disconnected'); } });
  });
  note('ready on port ' + port + ': ' + label);
  return { ok: true, port, label };
}

async function stop() {
  if (client) try { client.close(); } catch (e) {}
  client = null;
  await stopLive();
  if (srv) { try { srv.close(); } catch (e) {} srv = null; port = 0; }
  return { ok: true };
}

async function handle(cmd) {
  if (process.platform === 'win32') return { ok: false, err: 'A camera on USB works on Linux and macOS for now.' };
  if (cmd === 'start') return start();
  if (cmd === 'stop') return stop();
  if (cmd === 'log') return { ok: true, log: log.join('\n') };
  return { ok: false, err: 'unknown command' };
}

module.exports = { handle, stop };
