#!/usr/bin/env node
// Unit tests for pure logic in src/js and desktop/main.js.
// Usage: node --test tests/*.test.js
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

function loadCore() {
  const src = fs.readFileSync(path.join(root, 'src/js/00-core.js'), 'utf8')
    .replace(/^\s*\{\s*/, '');
  const ctx = {
    Math, Date, String, Array, Number,
    exports: {}
  };
  vm.runInNewContext(src + '\nexports.api = { clamp, pad, tc, safeName, natural };', ctx);
  return ctx.exports.api;
}

function loadZip() {
  const src = fs.readFileSync(path.join(root, 'src/js/14-zip.js'), 'utf8');
  const ctx = {
    Uint8Array, Uint32Array, ArrayBuffer, DataView,
    TextEncoder, TextDecoder, Blob, Map, Math, Error, Response,
    window: {},
    exports: {}
  };
  vm.runInNewContext(src + '\nexports.api = { crc32, ZipW, readZip };', ctx);
  return ctx.exports.api;
}

function loadDesktopInside() {
  const mainSrc = fs.readFileSync(path.join(root, 'desktop/main.js'), 'utf8');
  const m = mainSrc.match(/function inside\(base, rel\)\s*\{[\s\S]*?\n\}/);
  assert.ok(m, 'inside() function not found in desktop/main.js');
  const ctx = { path, Error, exports: {} };
  vm.runInNewContext(m[0] + '\nexports.inside = inside;', ctx);
  return ctx.exports.inside;
}

describe('00-core.js helpers', () => {
  const { clamp, pad, tc, safeName, natural } = loadCore();

  it('clamps numbers to [a, b]', () => {
    assert.equal(clamp(5, 1, 10), 5);
    assert.equal(clamp(-3, 1, 10), 1);
    assert.equal(clamp(42, 1, 10), 10);
  });

  it('pads frame numbers to 4 digits', () => {
    assert.equal(pad(1), '0001');
    assert.equal(pad(12345), '12345');
  });

  it('formats timecode mm:ss.cc', () => {
    assert.equal(tc(0), '00:00.00');
    assert.equal(tc(65.5), '01:05.50');
  });

  it('sanitizes safeName and falls back to scene', () => {
    assert.equal(safeName('My Scene / 01!'), 'My_Scene_01');
    assert.equal(safeName('___'), 'scene');
    assert.equal(safeName(''), 'scene');
  });

  it('sorts strings naturally', () => {
    const arr = ['frame10.png', 'frame2.png', 'frame1.png'];
    assert.deepEqual(arr.sort(natural), ['frame1.png', 'frame2.png', 'frame10.png']);
  });
});

describe('14-zip.js ZipW / readZip / crc32', () => {
  const { crc32, ZipW, readZip } = loadZip();

  it('computes standard CRC-32 for "123456789"', () => {
    const bytes = new TextEncoder().encode('123456789');
    assert.equal(crc32(bytes), 0xcbf43926);
  });

  it('round-trips files including UTF-8 names and empty blobs', async () => {
    const z = new ZipW();
    const hello = new Blob([new TextEncoder().encode('hello cranimator')]);
    const empty = new Blob([]);
    z.add('sc01/frame_0001.txt', hello, crc32(new Uint8Array(await hello.arrayBuffer())));
    z.add('сцены/empty.bin', empty, crc32(new Uint8Array(0)));

    const zr = await readZip(z.blob());
    assert.deepEqual([...zr.names], ['sc01/frame_0001.txt', 'сцены/empty.bin']);
    assert.equal(await (await zr.get('sc01/frame_0001.txt')).text(), 'hello cranimator');
    assert.equal((await zr.get('сцены/empty.bin')).size, 0);
    assert.equal(await zr.get('missing.txt'), null);
  });

  it('rejects non-ZIP input', async () => {
    await assert.rejects(() => readZip(new Blob(['not a zip'])), /not a ZIP file/);
  });
});

describe('desktop/main.js inside() path guard', () => {
  const inside = loadDesktopInside();
  const base = path.resolve('/tmp/cranimator-proj');

  it('allows paths inside the project folder', () => {
    assert.equal(inside(base, ''), base);
    assert.equal(inside(base, 'sc01_cap/shot.png'), path.join(base, 'sc01_cap', 'shot.png'));
  });

  it('rejects non-absolute base and traversal outside base', () => {
    assert.throws(() => inside('relative/path', 'a.txt'), /no project folder/);
    assert.throws(() => inside(base, '../escape.txt'), /outside the project folder/);
    assert.throws(() => inside(base, '../cranimator-proj2/a.txt'), /outside the project folder/);
  });
});
