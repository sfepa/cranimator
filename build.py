#!/usr/bin/env python3
"""Build Cranimator-<version>.html: replace each '<!-- @include path -->' line in src/index.html
with the contents of src/<path>. Usage: python3 build.py [output]  (default: dist/Cranimator-<version>.html)"""
import re, sys, pathlib
src = pathlib.Path(__file__).parent / 'src'
pat = re.compile(r'^<!-- @include (\S+) -->$')
def read_part(path):
    return path.read_text(encoding='utf-8').rstrip('\n')

lines = []
for line in (src / 'index.html').read_text(encoding='utf-8').rstrip('\n').split('\n'):
    m = pat.match(line)
    lines.append(read_part(src / m.group(1)) if m else line)
html = '\n'.join(lines) + '\n'
ver = re.search(r"const VERSION='([^']+)'", html).group(1)
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else f'dist/Cranimator-{ver}.html')
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html, encoding='utf-8')
print(f'Built {out} — version {ver}, {len(html.encode())} bytes')
