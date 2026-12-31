#!/usr/bin/env python3
"""Re-split a one-file Cranimator HTML back into src/ parts, using each part's first line as its anchor.
Usage: python3 tools/split.py Cranimator-<version>.html src   (for editing the built file directly, then splitting it back)"""
import re,sys,pathlib
mono=pathlib.Path(sys.argv[1]).read_text(encoding='utf-8').split('\n')
src=pathlib.Path(sys.argv[2])
tpl=(src/'index.html').read_text(encoding='utf-8').split('\n')
pat=re.compile(r'^<!-- @include (\S+) -->$')
inc=[m.group(1) for l in tpl if (m:=pat.match(l))]
# template fixed lines between includes are matched literally; parts run from anchor to the line before next anchor/fixed line
out_tpl=[];i=0;changed=[]
ti=0
while ti<len(tpl)-1:
    m=pat.match(tpl[ti])
    if not m:
        assert mono[i]==tpl[ti] or ti<8, (ti,tpl[ti][:60],mono[i][:60])
        out_tpl.append(mono[i]);i+=1;ti+=1;continue
    # collect part until the next template line (anchor of next include or fixed line)
    nxt=tpl[ti+1]; m2=pat.match(nxt)
    end_anchor=(src/m2.group(1)).read_text(encoding='utf-8').split('\n')[0] if m2 else nxt
    rest=tpl[ti+1:-1]
    if not any(pat.match(x) for x in rest): j=len(mono)-1-len(rest)
    else:
        j=i+1
        while mono[j]!=end_anchor: j+=1
    body='\n'.join(mono[i:j])+'\n'; f=src/m.group(1)
    if f.read_text(encoding='utf-8')!=body: changed.append(m.group(1)); f.write_text(body,encoding='utf-8')
    out_tpl.append(tpl[ti]); i=j; ti+=1
new_tpl='\n'.join(out_tpl)+'\n'
if new_tpl!=(src/'index.html').read_text(encoding='utf-8'): changed.append('index.html'); (src/'index.html').write_text(new_tpl,encoding='utf-8')
print('\n'.join(changed))
