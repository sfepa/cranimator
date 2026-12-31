/* ---------- timeline ---------- */
async function loadThumbs(){
  const need=[...new Set(SC.frames.map(f=>f.id))].filter(id=>!thumbs.has(id));
  for(let i=0;i<need.length;i+=24){await Promise.all(need.slice(i,i+24).map(async id=>{const r=await DB.get('blobs',id);if(r&&r.thumb)thumbs.set(id,URL.createObjectURL(r.thumb))}));renderTL()}
}
function calcCum(){const c=[0];for(const f of SC.frames)c.push(c[c.length-1]+f.hold);S.cum=c}
function renderTL(){
  calcCum();const CW=CWe(),full=CW>=maxCW()-1,fr=SC.frames,n=fr.length,io=hasIn()||hasOut(),[a,b]=ioFrames(),ins=insIdx(),LW=liveW();let h='';
  const live=`<div class="cell live${SET.liveLock?' locked':''}" data-i="live" draggable="${!SET.liveLock}" style="width:${LW}px" title="${SET.liveLock?'LIVE — the next shot goes here. Unlock the padlock to move it between frames':'LIVE — drag it to where the next shots should go; lock to return it to the end'}"><svg class="li"><use href="#i-camera"/></svg><span class="lt">LIVE</span><button class="lock" title="${SET.liveLock?'Unlock to move LIVE':'Lock LIVE at the end'}"><svg class="li"><use href="#i-${SET.liveLock?'lock':'unlock'}"/></svg></button></div>`;
  for(let i=0;i<n;i++){if(i===ins)h+=live;const f=fr[i],u=thumbs.get(f.id);
    let cls='cell';if(io&&(i<a||i>b))cls+=' out';if(SC.inP===i)cls+=' inm';if(SC.outP===i)cls+=' outm';
    if(f.hold>1)cls+=' held';if(f.pend)cls+=' pend';const mk=f.mark;
    h+=`<div class="${cls}" data-i="${i}" draggable="true" style="width:${f.hold*CW}px"><span class="th" style="width:${CW}px;${u?`background-image:url(${u})`:''}"></span><em class="rg"></em>${mk?`<i class="mks" style="background:${mkCol(mk)}"></i>`:''}${SET.stabOn&&stabReady()&&stCur(f)?`<span class="sti${f.stOff?' off':''}" title="${f.stOff?'Left out of stabilization — click to stabilize this frame again':'Stabilized — click to leave this frame as shot'}">${STI}</span>`:''}${(()=>{const t=stCur(f);return t&&!t.ok?'<span class="stw" title="Registration marks not found — check this frame (Alt + arrows to nudge)">!</span>':t&&t.man?'<span class="stw man" title="Aligned by hand">✋</span>':''})()}<b>${i+1}</b><s class="mk${mk?'':' empty'}" style="${mk?`color:${mkCol(mk)}`:''}" title="${mk?(MK_SIMPLE?'Marked — click to write a comment':'Marked — click to change colour, comment or remove'):'Mark this frame'}">${mk?STAR_OUT:'<svg class="i"><use href="#i-star"/></svg>'}</s>${f.hold>1?`<i>×${f.hold}</i>`:''}${f.note?'<u></u>':''}</div>`}
  if(ins>=n)h+=live;
  tl.innerHTML=h;tl.classList.toggle('tiny',CW<30);
  fr.forEach((f,i)=>{if(f.note){const u=tl.querySelector(`.cell[data-i="${i}"] u`);if(u)u.textContent=f.note;const m=tl.querySelector(`.cell[data-i="${i}"] .mk`);if(m&&f.mark)m.title=f.note}});
  lastPlayCell=-1;pheadX=-1;drawWave();
  const ww=$('#wave').style.display==='block'?$('#wave').width:0;$('#rulerBox').style.width=Math.max(tlW(),ww)+'px';
  renderRefTracks();updSel();drawRuler();updStat();
}
function updSel(){
  const n=len();
  for(const c of tl.children){if(c.dataset.i==='live'){c.classList.toggle('cur',S.pos>=n);continue}const i=+c.dataset.i;c.classList.toggle('sel',S.sel.has(i));c.classList.toggle('cur',i===S.pos)}
  /* frames selected side by side share one frame: drop the blue edge between neighbours */
  {const cs=[...tl.children];cs.forEach((c,k)=>{const on=c.classList.contains('sel'),pl=on&&k>0&&cs[k-1].classList.contains('sel'),nx=on&&k<cs.length-1&&cs[k+1].classList.contains('sel');c.classList.toggle('sjl',pl);c.classList.toggle('sjr',nx)})}
  const cur=S.pos>=n?tl.querySelector('.cell.live'):tl.querySelector(`.cell[data-i="${S.pos}"]`);if(cur&&!scrubbing)cur.scrollIntoView({block:'nearest',inline:'nearest'});
}
function updStat(){const n=len(),ex=exAt(n),rl=refLenEx();$('#stat').textContent=`Frames: ${n} · exposures: ${ex} · ${tc(ex/SC.fps)} at ${SC.fps} fps`+(rl>ex?` · scene with reference ${tc(rl/SC.fps)}`:'')}
tl.addEventListener('click',e=>{
  if(S.markTool)setMarkTool(false);
  const c=e.target.closest('.cell');if(!c)return;
  const mkb=e.target.closest('.mk');if(mkb&&c.dataset.i!=='live'){e.stopPropagation();markClick(+c.dataset.i,mkb);return}
  if(e.target.closest('.sti')&&c.dataset.i!=='live'){e.stopPropagation();const f=SC.frames[+c.dataset.i];if(!f)return;pushUndo();if(f.stOff)delete f.stOff;else f.stOff=true;
    toast(f.stOff?'This frame is left as shot — not stabilized':'This frame is stabilized again');saveScene();renderTL();return}
  if(P.playing)stopPlay();
  if(c.dataset.i==='live'){if(e.target.closest('.lock')){toggleLiveLock();return}return goLive()}
  const i=+c.dataset.i;
  if(e.shiftKey&&S.anchor!=null){S.sel=new Set();for(let k=Math.min(S.anchor,i);k<=Math.max(S.anchor,i);k++)S.sel.add(k);S.pos=i;updSel();return}
  if(e.ctrlKey||e.metaKey){S.sel.has(i)?S.sel.delete(i):S.sel.add(i);S.anchor=i;S.pos=i;updSel();return}
  goTo(i);
});
/* frame marks: a coloured star with an optional comment (the comment is the frame note) */
const STAR_OUT='<svg class="i so" viewBox="-1 -1 26 26"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="currentColor" stroke="#fff" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke"/></svg>';
const MK_COL=['#ff453a','#ff9f0a','#ffd60a','#30d158','#0a84ff','#bf5af2'];let mkIdx=-1;
/* test: white marks, the pop-up holds only the comment. false = the coloured marks and buttons as before (stored colours are kept) */
const MK_SIMPLE=true,mkCol=m=>MK_SIMPLE?'#ffffff':m.c;
function toggleMark(){if(!SC)return;const n=len(),ids=S.sel.size>1?[...S.sel]:S.pos<n?[S.pos]:[];if(!ids.length)return toast('Choose a frame to mark');
  pushUndo();const on=!ids.every(i=>SC.frames[i].mark);ids.forEach(i=>{if(on)SC.frames[i].mark=SC.frames[i].mark||{c:MK_COL[0]};else delete SC.frames[i].mark});saveScene();renderTL()}
function markClick(i,el){const f=SC.frames[i];if(!f)return;if(!f.mark){pushUndo();f.mark={c:MK_COL[0]};saveScene();renderTL();el=tl.querySelector(`.cell[data-i="${i}"] .mk`)}openMark(i,el)}
function openMark(i,el){const f=SC.frames[i],pop=$('#mkPop');mkIdx=i;pop.classList.toggle('simple',MK_SIMPLE);
  const sw=pop.querySelector('.sw');sw.textContent='';MK_COL.forEach(c=>{const b=document.createElement('button');b.style.background=c;b.title='Colour';b.classList.toggle('on',f.mark.c===c);
    b.onclick=()=>{pushUndo();f.mark.c=c;saveScene();renderTL();sw.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b))};sw.append(b)});
  pop.querySelector('textarea').value=f.note||'';pop.hidden=false;
  const r=(el||tl).getBoundingClientRect(),ph=pop.offsetHeight;pop.style.left=clamp(r.left-100,6,innerWidth-242)+'px';pop.style.top=Math.max(6,r.top-ph-8)+'px';
  setTimeout(()=>pop.querySelector('textarea').focus(),0)}
function closeMark(){const pop=$('#mkPop');if(pop.hidden)return;const f=SC&&SC.frames[mkIdx],t=pop.querySelector('textarea').value.slice(0,200);
  if(f&&(f.note||'')!==t){pushUndo();f.note=t;saveScene();renderTL()}pop.hidden=true;mkIdx=-1}
$('#mkPop .ok').addEventListener('click',closeMark);
$('#mkPop .del').addEventListener('click',()=>{const f=SC.frames[mkIdx];closeMark();if(f&&f.mark){pushUndo();delete f.mark;saveScene();renderTL()}});
$('#mkPop').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'||(e.key==='Enter'&&!e.shiftKey)){e.preventDefault();closeMark()}});
document.addEventListener('pointerdown',e=>{if(!$('#mkPop').hidden&&!e.target.closest('#mkPop')&&!e.target.closest('.mk'))closeMark()},true);
function rangeFill(el){const a=+el.min||0,b=el.max===''?100:+el.max,v=+el.value;el.style.setProperty('--fill',(b>a?(v-a)/(b-a)*100:0)+'%')}
document.addEventListener('input',e=>{if(e.target.type==='range')rangeFill(e.target)},true);
setInterval(()=>{for(const el of document.querySelectorAll('input[type=range]'))if(el._fv!==el.value){el._fv=el.value;rangeFill(el)}},250);
function toggleLiveLock(){SET.liveLock=!SET.liveLock;if(SET.liveLock){SET.insert=false;S.insAt=null}saveSet();renderTL();
  toast(SET.liveLock?'LIVE locked at the end of the scene':'LIVE unlocked — drag it between frames to insert new shots there',3500)}
function moveLive(to){const n=len();if(to>=n){SET.insert=false;S.insAt=null}else{SET.insert=true;S.insAt=Math.max(0,to)}saveSet();S.pos=n;S.sel.clear();S.scrubEx=null;renderTL()}
let dragFrom=null,dragLive=false;
const dropIdx=c=>!c?len():c.dataset.i==='live'?insIdx():+c.dataset.i;
tl.addEventListener('dragstart',e=>{const c=e.target.closest('.cell');if(!c){e.preventDefault();return}
  if(c.classList.contains('live')){if(SET.liveLock){e.preventDefault();toast('Unlock LIVE (padlock) to move it');return}dragLive=true;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','sf-live');return}
  const i=+c.dataset.i;if(!S.sel.has(i)){S.sel=new Set([i]);S.anchor=i;updSel()}dragFrom=[...S.sel].sort((a,b)=>a-b);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','sf-frames')});
function dropAt(e){const c=e.target.closest&&e.target.closest('#tl .cell');
  if(!c){const last=tl.lastElementChild;return{idx:len(),c:last,right:true}}
  if(c.dataset.i==='live')return{idx:insIdx(),c,right:false};
  const r=c.getBoundingClientRect(),i=+c.dataset.i,right=e.clientX>r.left+r.width/2;return{idx:right?i+1:i,c,right}}
tlwrap.addEventListener('dragover',e=>{if(!dragFrom&&!dragLive)return;e.preventDefault();const t=dropAt(e);$$('.cell.drop,.cell.dropR').forEach(x=>{x.classList.remove('drop');x.classList.remove('dropR')});if(t.c)t.c.classList.add(t.right?'dropR':'drop')});
tlwrap.addEventListener('drop',e=>{if(!dragFrom&&!dragLive)return;e.preventDefault();e.stopPropagation();const t=dropAt(e);$$('.cell.drop,.cell.dropR').forEach(x=>{x.classList.remove('drop');x.classList.remove('dropR')});if(dragLive){dragLive=false;moveLive(t.idx);return}moveFrames(dragFrom,t.idx);dragFrom=null});
tl.addEventListener('dragend',()=>{dragFrom=null;dragLive=false;$$('.cell.dropR').forEach(x=>x.classList.remove('dropR'));$$('.cell.drop').forEach(x=>x.classList.remove('drop'))});
function moveFrames(idx,to){
  if(idx.length===1&&(to===idx[0]||to===idx[0]+1))return;
  pushUndo();const fr=SC.frames,set=new Set(idx),moving=idx.map(i=>fr[i]),before=idx.filter(i=>i<to).length;
  const rest=fr.filter((_,i)=>!set.has(i)),at=to-before;rest.splice(at,0,...moving);SC.frames=rest;
  S.sel=new Set(moving.map((_,k)=>at+k));S.pos=at;S.anchor=at;changed();
}

