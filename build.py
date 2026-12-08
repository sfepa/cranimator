#!/usr/bin/env python3
"""Build Holdframe.html: replace each '<!-- @include path -->' line in src/index.html
with the contents of src/<path>. Usage: python3 build.py [output]"""
import re, sys, pathlib
src = pathlib.Path(__file__).parent / 'src'
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/Holdframe.html')
pat = re.compile(r'^<!-- @include (\S+) -->$')
lines = []
for line in (src / 'index.html').read_text(encoding='utf-8').split('\n')[:-1]:
    m = pat.match(line)
    lines.append((src / m.group(1)).read_text(encoding='utf-8')[:-1] if m else line)
html = '\n'.join(lines) + '\n'
ver = re.search(r"const VERSION='([^']+)'", html).group(1)
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html, encoding='utf-8')
print(f'Built {out} — version {ver}, {len(html.encode())} bytes')
