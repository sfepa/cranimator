#!/usr/bin/env python3
"""Smoke test for a built Cranimator HTML file, in Chrome with a fake camera.

It loads the app, makes a project, starts the camera, captures frames, runs a short time-lapse,
steps through the zoom modes and opens the main dialogs. It fails on any page error or console error.

Usage:  python3 tests/smoke.py dist/Cranimator-<version>.html
Needs:  pip install playwright   and Chrome or Chromium (CHROME=/path/to/chrome if not /usr/bin/google-chrome)
"""
import asyncio, os, pathlib, shutil, sys, tempfile
from playwright.async_api import async_playwright

def find_chrome():
    if os.environ.get('CHROME'): return os.environ['CHROME']
    for c in ('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
              '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'):
        if os.path.exists(c): return c
    return None  # Playwright's own Chromium, if installed

async def main(src):
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='cranimator-test-'))
    page_file = tmp / 'app.html'
    # a hook the test uses to run code inside the app's own scope
    html = pathlib.Path(src).read_text(encoding='utf-8')
    assert 'function fixIO(){' in html, 'hook point fixIO() not found'
    page_file.write_text(html.replace('function fixIO(){', 'window.__E=x=>eval(x);function fixIO(){', 1), encoding='utf-8')
    errors, steps = [], []
    async with async_playwright() as p:
        args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']
        ctx = await p.chromium.launch_persistent_context(str(tmp / 'profile'), executable_path=find_chrome(), args=args,
                                                         viewport={'width': 1400, 'height': 860})
        pg = ctx.pages[0]
        pg.on('pageerror', lambda e: errors.append(f'page error: {e}'))
        # the phone pairing service may be out of reach (offline, CI): its connection errors are not the app's
        pg.on('console', lambda m: errors.append(f'console {m.type}: {m.text[:300]}') if m.type == 'error' and 'peerjs.com' not in m.text else None)
        E = lambda code: pg.evaluate('x=>window.__E(x)', code)
        async def step(name, code, wait=600):
            await E(code); await pg.wait_for_timeout(wait); steps.append(name)

        await pg.goto(page_file.as_uri()); await pg.wait_for_timeout(2500)
        await step('new project', "(async()=>{const p=newProjObj('Smoke test','1920x1080',12,null);projects.push(p);await DB.put('projects',p);await openProject(p)})()", 1500)
        await step('camera', 'startCam()', 2500)
        assert await E('camReady()'), 'the fake camera did not start'
        for i in range(3): await step(f'capture {i+1}', 'capture()', 900)
        n = await E('SC.frames.length')
        assert n == 3, f'expected 3 frames after 3 captures, got {n}'
        r = await E("(async()=>{const r=await DB.get('blobs',SC.frames[0].id);return !!(r&&r.png&&r.thumb)})()")
        assert r, 'a captured frame has no stored picture'
        await step('time-lapse', 'SET.ivSec=1;SET.ivCount=2;toggleIv()', 3500)
        n2 = await E('SC.frames.length')
        assert n2 == 5, f'expected 5 frames after a 2-frame time-lapse, got {n2}'
        for m in ('project', 'actual', 'fit'): await step(f'zoom {m}', f"setZoomMode('{m}')", 300)
        await step('onion on', "SET.onionOn=true;saveSet();lastDrawRect=''", 400)
        await step('go to frame 2', 'goTo(1)', 400)
        await step('about', "$('#dAbout').showModal()", 300); await E("$('#dAbout').close()")
        await step('camera dialog', 'openPhone()', 400); await E("$('#dPhone').close()")
        await pg.screenshot(path=str(tmp / 'smoke.png'))
        await ctx.close()
    print('steps:', ', '.join(steps))
    print('screenshot:', tmp / 'smoke.png')
    if errors:
        print('ERRORS:'); [print(' ', e) for e in errors[:20]]; return 1
    print('ok'); return 0

if __name__ == '__main__':
    if len(sys.argv) < 2: print(__doc__); sys.exit(2)
    sys.exit(asyncio.run(main(sys.argv[1])))
