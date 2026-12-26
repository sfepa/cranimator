#!/usr/bin/env node
// Checks a built Cranimator HTML file: every inline <script> compiles,
// and the version notes (BUILDS) carry no straight apostrophes, which would break their strings.
// Usage: node tests/syntax.js dist/Cranimator-<version>.html
const fs = require('fs');
const file = process.argv[2];
if (!file) { console.error('usage: node tests/syntax.js <built html>'); process.exit(2); }
const html = fs.readFileSync(file, 'utf8');
let n = 0, bad = 0;
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  n++;
  try { new Function(m[1]); } catch (e) { bad++; console.error(`script ${n}: ${e.message}`); }
}
const b = html.match(/const BUILDS=\[\n([\s\S]*?)\]\];/);
if (!b) { bad++; console.error('BUILDS not found'); }
else {
  for (const line of b[1].split('\n')) {
    const m = line.match(/^\s*\['[^']*','[^']*','[^']*'\]?,?$/);
    if (line.trim() && !m) { bad++; console.error('BUILDS line does not parse (a straight apostrophe?): ' + line.slice(0, 100)); }
  }
}
const v = html.match(/const VERSION='([^']+)'/);
if (!v) { bad++; console.error('VERSION not found'); }
else if (b && !b[1].includes(`['${v[1]}',`)) { bad++; console.error(`BUILDS has no entry for VERSION ${v[1]}`); }
console.log(`${n} scripts, version ${v && v[1]}: ${bad ? bad + ' problem(s)' : 'ok'}`);
process.exit(bad ? 1 : 0);
