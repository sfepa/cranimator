/* ---------- full-resolution frame viewer: double-click a frame on the timeline ---------- */
document.body.insertAdjacentHTML('beforeend',`<div id="fview" hidden role="dialog" aria-modal="true" aria-label="Frame at full resolution">
<div class="fvbar"><span id="fvInfo"></span><span class="sp"></span>
<button id="fvPrev" title="Previous frame (←)" aria-label="Previous frame">◀</button><button id="fvNext" title="Next frame (→)" aria-label="Next frame">▶</button>
<button id="fvGray" title="Black and white (B)">B/W</button><button id="fvFit" title="Fit to window (0)">Fit</button><button id="fvOne" title="Actual pixels (1)">1:1</button><button id="fvClose" title="Close (Esc)" aria-label="Close">✕</button></div>
<div id="fvStage"><img id="fvImg" alt=""></div></div>`);
const FV={i:-1,url:null,w:0,h:0,z:1,x:0,y:0,fit:true,drag:null,seq:0};
const fvStage=$('#fvStage'),fvImg=$('#fvImg');
function fvFitZ(){const r=fvStage.getBoundingClientRect();return Math.min(r.width/FV.w,r.height/FV.h,1)}
function fvApply(){if(!FV.w)return;if(FV.fit){FV.z=fvFitZ();FV.x=0;FV.y=0}
  fvImg.style.width=FV.w*FV.z+'px';fvImg.style.height=FV.h*FV.z+'px';fvImg.style.transform=`translate(${FV.x}px,${FV.y}px)`;
  fvImg.style.filter=grayOn()?'grayscale(100%)':'';$('#fvGray').classList.toggle('on',grayOn());$('#fvFit').classList.toggle('on',FV.fit);$('#fvOne').classList.toggle('on',!FV.fit&&Math.abs(FV.z-1)<.001)}
const fmtMB=b=>b>=1048576?(b/1048576).toFixed(1)+' MB':Math.round(b/1024)+' KB';
async function fvShow(i){
  if(!SC||i<0||i>=SC.frames.length)return;const f=SC.frames[i],my=++FV.seq;FV.i=i;
  const r=await frameRec(f.id);if(my!==FV.seq||!r||!r.png)return;
  if(FV.url)URL.revokeObjectURL(FV.url);FV.url=URL.createObjectURL(r.png);FV.w=r.w;FV.h=r.h;
  fvImg.src=FV.url;FV.fit=true;fvApply();
  const parts=[`Frame ${i+1} of ${SC.frames.length}`,`${r.w}×${r.h}`,fmtMB(r.png.size)+' PNG'];
  if(f.hold>1)parts.push('hold ×'+f.hold);
  if(f.at)parts.push(new Date(f.at).toLocaleString([], {day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}));
  if(f.src)parts.push(f.src);
  $('#fvInfo').textContent=parts.join(' · ');
  $('#fvPrev').disabled=i<=0;$('#fvNext').disabled=i>=SC.frames.length-1;
}
function fvOpen(i){if(P.playing)stopPlay();$('#fview').hidden=false;fvShow(i);$('#fvClose').focus()}
function fvClose(){$('#fview').hidden=true;FV.seq++;if(FV.url){URL.revokeObjectURL(FV.url);FV.url=null}fvImg.removeAttribute('src');
  if(FV.i>=0&&SC&&FV.i<SC.frames.length){S.pos=FV.i;S.sel.clear();renderTL()}}
function fvZoomAt(z,cx,cy){const r=fvStage.getBoundingClientRect(),ox=cx-(r.left+r.width/2),oy=cy-(r.top+r.height/2),k=z/FV.z;
  FV.x=ox-(ox-FV.x)*k;FV.y=oy-(oy-FV.y)*k;FV.z=z;FV.fit=false;fvApply()}
tl.addEventListener('dblclick',e=>{const c=e.target.closest('.cell');if(!c||c.dataset.i==='live'||e.target.closest('.mk'))return;e.preventDefault();fvOpen(+c.dataset.i)});
$('#fvClose').addEventListener('click',fvClose);
$('#fvPrev').addEventListener('click',()=>fvShow(FV.i-1));$('#fvNext').addEventListener('click',()=>fvShow(FV.i+1));
$('#fvFit').addEventListener('click',()=>{FV.fit=true;fvApply()});
$('#fvGray').addEventListener('click',()=>{setOpt('proof',grayOn()?'off':'gray');fvApply()});
$('#fvOne').addEventListener('click',()=>{const r=fvStage.getBoundingClientRect();fvZoomAt(1,r.left+r.width/2,r.top+r.height/2)});
fvStage.addEventListener('wheel',e=>{e.preventDefault();if(!FV.w)return;const z=clamp(FV.z*Math.pow(1.0018,-e.deltaY),fvFitZ()*.5,8);fvZoomAt(z,e.clientX,e.clientY)},{passive:false});
fvStage.addEventListener('pointerdown',e=>{if(e.button!==0)return;FV.drag={x:e.clientX,y:e.clientY,ox:FV.x,oy:FV.y};fvStage.setPointerCapture(e.pointerId);fvStage.classList.add('grab')});
fvStage.addEventListener('pointermove',e=>{if(!FV.drag)return;FV.x=FV.drag.ox+e.clientX-FV.drag.x;FV.y=FV.drag.oy+e.clientY-FV.drag.y;FV.fit=false;fvApply()});
const fvUp=()=>{FV.drag=null;fvStage.classList.remove('grab')};fvStage.addEventListener('pointerup',fvUp);fvStage.addEventListener('pointercancel',fvUp);
fvStage.addEventListener('dblclick',e=>{if(FV.fit)fvZoomAt(1,e.clientX,e.clientY);else{FV.fit=true;fvApply()}});
window.addEventListener('resize',()=>{if(!$('#fview').hidden&&FV.fit)fvApply()});
window.addEventListener('keydown',e=>{if($('#fview').hidden)return;const k=e.key;
  if(k==='Escape')fvClose();else if(k==='b'||k==='B'){e.preventDefault();$('#fvGray').click()}else if(k==='ArrowLeft')fvShow(FV.i-1);else if(k==='ArrowRight')fvShow(FV.i+1);
  else if(k==='0'){FV.fit=true;fvApply()}else if(k==='1')$('#fvOne').click();
  if(k!=='Tab'){e.preventDefault();e.stopImmediatePropagation()}},true);/* nothing else reaches the app while the viewer is open: no capture, no delete */
window.addEventListener('keyup',e=>{if(!$('#fview').hidden&&e.key!=='Tab'){e.preventDefault();e.stopImmediatePropagation()}},true);
