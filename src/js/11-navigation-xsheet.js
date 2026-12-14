/* ---------- navigation & editing ---------- */
function changed(){saveScene();renderTL();renderXS()}
function goTo(i){
  if(P.playing)stopPlay();S.scrubEx=null;const n=len();S.pos=clamp(i,0,n);
  if(S.pos<n){S.sel=new Set([S.pos]);S.anchor=S.pos;playAudio(exAt(S.pos)/SC.fps,Math.max(SC.frames[S.pos].hold/SC.fps,scrubbing?.12:0))}
  else S.sel.clear();
  updSel();
}
function goLive(){if(P.playing)stopPlay();S.scrubEx=null;S.pos=len();S.sel.clear();updSel()}
function step(d){if(P.playing)stopPlay();const n=len(),e0=exAt(n),end=sceneEx();
  /* LIVE and the reference beyond it: arrows move through the reference too */
  if(S.pos>=n&&!SET.insert){const cur=S.scrubEx!=null?S.scrubEx:e0,t=cur+d;
    if(d>0){if(cur+1>=end)return;const to=Math.min(end-1,t);goLive();if(to>e0){S.scrubEx=to;playAudio(to/SC.fps,1/SC.fps)}return}
    if(S.scrubEx!=null){if(t>e0){goLive();S.scrubEx=t;playAudio(t/SC.fps,1/SC.fps);return}goLive();if(t===e0)return;d=t-e0}}
  if(S.pos>=n&&d>0)return;goTo(Math.min(S.pos+d,n))}
function targets(){const n=len();if(S.sel.size)return[...S.sel].filter(i=>i<n).sort((a,b)=>a-b);return S.pos<n?[S.pos]:[]}
const snap=()=>JSON.stringify({f:SC.frames,i:SC.inP,o:SC.outP});
function pushUndo(){undoS.push(snap());if(undoS.length>300)undoS.shift();redoS=[]}
function restore(s){const o=JSON.parse(s);SC.frames=o.f;SC.inP=o.i;SC.outP=o.o;S.pos=Math.min(S.pos,len());S.sel.clear();changed();loadThumbs()}
function undo(){if(vecOn()){const h=curveHist.length&&curveHist[curveHist.length-1].k===vecKey()?curveHist.pop():null;if(h){SC[h.k]=JSON.parse(h.j);CVsel=-1;CVnew=false;drawCurves();saveScene()}else toast('Nothing to undo');return}if(drawTool&&drawHist.length){dx.putImageData(drawHist.pop(),0,0);saveDraw();return}if(!undoS.length)return toast('Nothing to undo');redoS.push(snap());restore(undoS.pop())}
function redo(){if(!redoS.length)return;undoS.push(snap());restore(redoS.pop())}
function delSel(){const t=targets();if(!t.length)return;pushUndo();const set=new Set(t),wasLive=S.pos>=len();SC.frames=SC.frames.filter((_,i)=>!set.has(i));
  fixIO();S.pos=wasLive?len():Math.min(t[0],len());if(S.insAt!=null)S.insAt=Math.min(S.insAt-t.filter(i=>i<S.insAt).length,len());S.sel.clear();changed()}
function fixIO(){const n=len();if(SC.inP!=null&&SC.inP>=n)SC.inP=null;if(SC.outP!=null&&SC.outP>=n)SC.outP=null;if(SC.inMem!=null&&SC.inMem>=n)SC.inMem=null;if(SC.outMem!=null&&SC.outMem>=n)SC.outMem=null}
let lastBs=0;
function delLast(){const k=insIdx()-1;if(k<0)return;if(Date.now()-lastBs>800){lastBs=Date.now();toast('Press Backspace again to delete the last shot frame ('+(k+1)+')',1500);return}
  lastBs=0;pushUndo();SC.frames.splice(k,1);if(SET.insert&&S.insAt!=null)S.insAt=k;fixIO();S.pos=len();S.sel.clear();changed();toast('Frame '+(k+1)+' deleted (Ctrl+Z to bring it back)')}
function dupSel(){const t=targets();if(!t.length)return;pushUndo();const cp=t.map(i=>({...SC.frames[i]})),at=t[t.length-1]+1;SC.frames.splice(at,0,...cp);S.sel=new Set(cp.map((_,k)=>at+k));S.pos=at;changed()}
function holdSel(d){const t=targets();if(!t.length)return toast('Select frames on the timeline');pushUndo();t.forEach(i=>SC.frames[i].hold=clamp(SC.frames[i].hold+d,1,99));changed()}
function revSel(){const t=targets();if(t.length<2)return toast('Select several frames');pushUndo();const v=t.map(i=>SC.frames[i]).reverse();t.forEach((i,k)=>SC.frames[i]=v[k]);changed()}
function cycSel(){const t=targets();if(t.length<3)return toast('Select at least 3 frames');pushUndo();const cp=t.slice(1,-1).reverse().map(i=>({...SC.frames[i]})),at=t[t.length-1]+1;
  SC.frames.splice(at,0,...cp);S.sel=new Set(cp.map((_,k)=>at+k));changed();toast(`Added ${cp.length} frames in reverse order`)}
function copySel(){const t=targets();if(!t.length)return;CLIP=t.map(i=>({...SC.frames[i]}));toast(`Copied frames: ${CLIP.length}`)}
function cutSel(){copySel();delSel()}
function paste(){if(!CLIP.length)return;pushUndo();const at=S.pos<len()?S.pos+1:insIdx();SC.frames.splice(at,0,...CLIP.map(f=>({...f})));S.sel=new Set(CLIP.map((_,k)=>at+k));S.pos=at;changed();loadThumbs()}
function selAll(){S.sel=new Set(SC.frames.map((_,i)=>i));updSel()}
/* keys I / O: put In / Out on this frame */
function setIn(){if(S.pos>=len())return toast('Step onto a frame first');pushUndo();SC.inP=S.pos;SC.inMem=null;if(SC.outP!=null&&SC.outP<SC.inP)SC.outP=null;changed()}
function setOut(){if(S.pos>=len())return toast('Step onto a frame first');pushUndo();SC.outP=S.pos;SC.outMem=null;if(SC.inP!=null&&SC.inP>SC.outP)SC.inP=null;changed()}
/* the In / Out buttons: on and off; off hides the handle and keeps its place for the next time */
function togIO(k){const P=k+'P',M=k+'Mem',n=len();if(!SC)return;
  if(SC[P]!=null){pushUndo();SC[M]=SC[P];SC[P]=null}else{if(n<1)return toast('Shoot some frames first');pushUndo();let v=SC[M]!=null&&SC[M]<n?SC[M]:(S.pos<n?S.pos:(k==='in'?0:n-1));
    if(k==='in'&&SC.outP!=null)v=Math.min(v,SC.outP);if(k==='out'&&SC.inP!=null)v=Math.max(v,SC.inP);SC[P]=v;SC[M]=null}changed()}
function clrIO(){if(SC.inP==null&&SC.outP==null&&SC.inMem==null&&SC.outMem==null)return;pushUndo();SC.inP=SC.outP=SC.inMem=SC.outMem=null;changed()}
async function cutBack(){
  const n=len();if(!n)return;
  const o=await ask('Cut back',[{name:'n',label:'Go back to frame no.',type:'number',value:Math.max(1,n-5),min:1,max:n},{name:'del',label:'Delete the frames after it',type:'checkbox',value:true}],'Cut back');
  if(!o)return;const k=clamp(Math.round(o.n),1,n);
  if(o.del){pushUndo();SC.frames.length=k;fixIO();if(S.insAt!=null)S.insAt=k;S.pos=k;S.sel.clear();changed();toast(`Deleted frames: ${n-k}. Ctrl+Z to bring them back`)}else goTo(k-1);
}
const nudgeOnion=d=>{if(!SET.onionOn)SET.onionOn=true;setOpt('onion',clamp(SET.onion+d,0,100))};

$('#tMark').addEventListener('click',toggleMark);$('#bHome').addEventListener('click',()=>goTo(0));$('#bPrev').addEventListener('click',()=>step(-1));$('#bNext').addEventListener('click',()=>step(1));
$('#bPlay').addEventListener('click',()=>togglePlay(false));$('#bRev').addEventListener('click',()=>togglePlay(false,true));$('#bShort').addEventListener('click',()=>togglePlay(true));$('#bLive').addEventListener('click',goLive);
$('#cap').addEventListener('click',capture);
const tog=$('#bTog');tog.addEventListener('pointerdown',()=>{S.toggleHeld=true;tog.classList.add('on')});
for(const ev of ['pointerup','pointerleave','pointercancel'])tog.addEventListener(ev,()=>{S.toggleHeld=false;tog.classList.remove('on')});
$('#bAuto').addEventListener('click',()=>{S.auto=!S.auto;syncUI()});
$('#bZoom').addEventListener('click',()=>setZoomMode(S.zmode==='fit'?(S.customZ?'custom':'actual'):S.zmode==='custom'?'actual':'fit'));
$$('[data-expo]').forEach(b=>b.addEventListener('click',()=>setOpt('expo',+b.dataset.expo)));
$('#tDup').addEventListener('click',dupSel);$('#tDel').addEventListener('click',delSel);$('#tHm').addEventListener('click',()=>holdSel(-1));$('#tHp').addEventListener('click',()=>holdSel(1));
$('#tRev').addEventListener('click',revSel);$('#tIn').addEventListener('click',()=>togIO('in'));$('#tOut').addEventListener('click',()=>togIO('out'));$('#tClr').addEventListener('click',clrIO);
$('#tUndo').addEventListener('click',undo);$('#tRedo').addEventListener('click',redo);
$('#bLvReset').addEventListener('click',()=>{SET.bright=100;setOpt('contrast',100)});
$('#bFull').addEventListener('click',fullscreen);
function fullscreen(){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{})}
$('#stage').addEventListener('pointermove',e=>{const b=e.currentTarget.getBoundingClientRect();S.mx=(e.clientX-b.left)/b.width;S.my=(e.clientY-b.top)/b.height});

/* ---------- X-Sheet: taken out in 0.13.0 (the timeline does the same); the code is in the git history, src/js/11-navigation-xsheet.js of 0.12.0 ---------- */
function renderXS(){}

