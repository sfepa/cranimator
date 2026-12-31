/* ---------- image cache ---------- */
const CACHE_MAX=160,cache=new Map(),pending=new Map(),thumbs=new Map();
function lru(map,pend,max,key,load){
  if(map.has(key)){const b=map.get(key);map.delete(key);map.set(key,b);return b}
  if(!pend.has(key)){
    pend.set(key,load().then(b=>{pend.delete(key);if(b){map.set(key,b);while(map.size>max){const k=map.keys().next().value;const o=map.get(k);map.delete(k);if(o!==lastBmp&&o!==lastRef)o.close&&o.close()}}return b})
      .catch(()=>{pend.delete(key);return null}));
  }
  return null;
}
const getBmp=id=>lru(cache,pending,CACHE_MAX,id,()=>DB.get('blobs',id).then(r=>r?createImageBitmap(r.prev):null));
function clearCache(){for(const b of cache.values())b.close&&b.close();cache.clear();lastBmp=null;if(full.bmp){full.bmp.close();full.bmp=null;full.id=null}}
const full={id:null,bmp:null,loading:null};
function getFull(id){
  if(full.id===id&&full.bmp)return full.bmp;
  if(full.loading!==id){full.loading=id;frameRec(id).then(r=>createImageBitmap(r.png)).then(b=>{if(full.loading===id){full.bmp&&full.bmp.close();full.id=id;full.bmp=b}else b.close()}).catch(()=>{})}
  return null;
}
function preload(ids){const ps=[];for(const id of ids.slice(0,CACHE_MAX-20)){if(!cache.has(id)){getBmp(id);const p=pending.get(id);if(p)ps.push(p)}}return Promise.all(ps)}

const toBlob=(c,t,q)=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('could not encode the image')),t,q));
function scaled(src,sw,sh,maxW){const k=Math.min(1,maxW/sw);const c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*k));c.height=Math.max(1,Math.round(sh*k));c.getContext('2d').drawImage(src,0,0,c.width,c.height);return c}
async function derivs(src,w,h){return{prev:await toBlob(scaled(src,w,h,960),'image/jpeg',.88),thumb:await toBlob(scaled(src,w,h,220),'image/jpeg',.8)}}
/* frames: the browser keeps the full PNG in its storage; the desktop app keeps it as a file in the project folder (hooks set in 16d) */
let frameStoreHook=null,frameFileHook=null;
let frameReplaceHook=null;
async function replaceFrame(id,png,src,w,h,sc=SC){const d=await derivs(src,w,h),rec={png,...d,w,h};if(frameReplaceHook&&await frameReplaceHook(id,png,sc))delete rec.png;await DB.put('blobs',rec,id);
  const b=cache.get(id);if(b){cache.delete(id);if(b!==lastBmp&&b.close)b.close()}if(full.id===id){if(full.bmp)full.bmp.close();full.bmp=null;full.id=null}
  const u=thumbs.get(id);if(u)URL.revokeObjectURL(u);thumbs.set(id,URL.createObjectURL(d.thumb));FLK.means.delete(id)}
async function frameRec(id,sc=SC){const r=await DB.get('blobs',id);if(!r||r.png||!frameFileHook)return r;const b=await frameFileHook(id,sc);return b?{...r,png:b}:r}
async function storeFrame(png,src,w,h,kind){const id=uid();const d=await derivs(src,w,h),rec={png,...d,w,h};if(frameStoreHook&&await frameStoreHook(id,png,kind))delete rec.png;await DB.put('blobs',rec,id);thumbs.set(id,URL.createObjectURL(d.thumb));return id}

/* ---------- settings ↔ UI ---------- */
const PCT=['onion','bright','contrast','maskOp','drawOp','pathOp','vol'];
/* Proof: the Mode list names a mode (Off is the Proof button); only the options of that mode are shown */
const PF_TIP={gray:'<b>Black and white (tones):</b> the scene without colour — its values, accents and patches of light and dark. Also in the full-resolution view (B/W there, or the B key). The onion skin stays on.',
  matte:'<b>Key matte:</b> the subject should be solid white and the screen solid black. Grey on the screen means uneven light or shadows; grey inside the subject means spill or colours too close to the key. Key colour, Tolerance and Softness set what counts as the screen.',
  comp:'<b>Key composite:</b> the subject cut out over a checkerboard or a colour, as it will look after keying. Key colour, Tolerance and Softness set what is cut away; Spill suppression takes the screen colour off the edges.',
  even:'<b>Background evenness:</b> the screen is painted in bands of brightness, the subject is dimmed. One band means even light; several bands mean move or soften the screen lights. Key colour, Tolerance and Softness set which part of the picture is the screen.',
  bw:'<b>High-contrast B/W:</b> everything brighter than the threshold turns white, the rest black — to check that a luma key (a black or white background) will separate cleanly.'};
const PF_TAIL='<br><br>Works on live view and shot frames; never changes captures or export. Toggle with K.';
function updProofOpts(){const m=SET.proof!=='off'?SET.proof:(SET.proofLast||'gray');const sel=$('select[data-set=proof]');if(sel&&document.activeElement!==sel)sel.value=m;
  const pi=$('#pfInfo');if(pi){pi.dataset.tip=(PF_TIP[m]||'')+PF_TAIL+(m!=='gray'?' The onion skin is hidden in this mode.':'');pi.setAttribute('aria-label',pi.dataset.tip.replace(/<[^>]+>/g,''))}
  $$('#p-key .pgrp').forEach(g=>{g.hidden=!g.dataset.modes.split(' ').includes(m)})}
function syncUI(){
  $$('[data-set]').forEach(el=>{const k=el.dataset.set;if(el.type==='checkbox')el.checked=!!SET[k];else if(document.activeElement!==el)el.value=SET[k]});
  $$('[data-out]').forEach(el=>el.textContent=SET[el.dataset.out]+(PCT.includes(el.dataset.out)?'%':''));
  $$('[data-tog]').forEach(el=>el.classList.toggle('on',!!SET[el.dataset.tog]));
  $('#bAuto').classList.toggle('on',S.auto);$$('[data-expo]').forEach(b=>b.classList.toggle('on',+b.dataset.expo===SET.expo));
  updProofOpts();$('#draw').style.opacity=SET.drawOp/100;$('#curv').style.opacity=SET.drawOp/100;$('#mpath').style.opacity=SET.pathOp/100;
  const mcw=maxCW();if(SET.cw>mcw)SET.cw=mcw;$$('[data-set=cw]').forEach(el=>{el.max=mcw;el.value=SET.cw});$$('[data-out=cw]').forEach(el=>el.textContent=SET.cw);
  document.body.style.setProperty('--th',SET.th+'px');
  document.body.classList.toggle('hints',!!SET.hints);document.body.classList.toggle('press-blue',SET.pressCol==='blue');
  document.body.classList.toggle('noside',!SET.side);{const b=$('#bPanel');if(b.dataset.side!==String(SET.side)){b.dataset.side=String(SET.side);if(typeof setBtn==='function'&&b.classList.contains('ib'))setBtn(b,'panel',SET.side?'Tools':'Show tools');b.classList.toggle('on',!SET.side)}}
  for(const m of ['text','icons','both'])document.body.classList.toggle('ui-'+m,SET.ui===m);
  $('#bProof').classList.toggle('on',SET.proof!=='off');
}
function setOpt(k,v){SET[k]=v;saveSet();syncUI();onSet(k);updOrient()}
/* camera orientation buttons: lit when mirrored / flipped, the turn written beside them */
function updOrient(){const m=$('#bCamMir');if(!m)return;m.classList.toggle('on',!!SET.mirror);$('#bCamFlip').classList.toggle('on',!!SET.flipV);
  const t=((+SET.turn||0)%360+360)%360;$('#camTurn').textContent=t===0?'not turned':'turned '+t+'°';
  $('#bCamCw').classList.toggle('on',t!==0)}
$('#bCamMir').addEventListener('click',()=>setOpt('mirror',!SET.mirror));
$('#bCamFlip').addEventListener('click',()=>setOpt('flipV',!SET.flipV));
$('#bCamCw').addEventListener('click',()=>setOpt('turn',(((+SET.turn||0)+90)%360)));
setTimeout(updOrient,0);
function onSet(k){
  if(k==='res'){startCam();updResNote();lastDrawRect=''}
  else if(k==='cw'){if(!SC)return;renderTL();tlwrap.scrollLeft=exAt(Math.min(S.pos,len()))*CWe()-tlwrap.clientWidth/2;drawRuler()}
  else if(k==='insert'){S.insAt=SET.insert?(S.pos<len()?S.pos+1:len()):null;updSel()}
  else if(k==='penColor'||k==='penSize'){if(vecOn()&&CVsel>=0&&curves()[CVsel]){const c=curves()[CVsel];curvePush();c.color=SET.penColor;c.size=SET.penSize;drawCurves();saveScene()}else if(!drawTool)setTool('pen')}
  else if(k==='proof'){if(SET.proof!=='off'){SET.proofLast=SET.proof;saveSet()}updProofOpts()}
  else if(k==='th'){if(SC)renderTL()}
  else if(k==='shutterSnd')playShutter(SET.shutterSnd);
  else if(k==='turn'){liveSt=null;tplCache.key='';if(SC&&SC.w&&len()){const d=camDims();if(d.w&&(d.w>d.h)!==(SC.w>SC.h))toast('This scene was shot the other way round. New shots will not match its frames — start a new scene for upright shots.',7000)}}
}
$$('[data-set]').forEach(el=>{
  const k=el.dataset.set;
  el.addEventListener(el.type==='checkbox'||el.tagName==='SELECT'?'change':'input',()=>{
    let v=el.type==='checkbox'?el.checked:el.value;
    if(typeof DEF[k]==='number'){v=Number(v);if(!isFinite(v))return}
    setOpt(k,v);
  });
});
$$('[data-tog]').forEach(el=>el.addEventListener('click',()=>setOpt(el.dataset.tog,!SET[el.dataset.tog])));
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.closest('dialog'))b.blur()});
document.addEventListener('change',e=>{if(e.target.type==='range'||e.target.type==='checkbox')e.target.blur()});

function showTab(t){if(!$('#p-'+t))t='shoot';SET.tab=t;saveSet();
  /* a drawing tool stays on only while its tab is open: elsewhere nothing would show that clicks on the picture draw */
  if(typeof drawTool!=='undefined'&&drawTool){const b=$(`[data-tool="${drawTool}"]`);if(!b||!b.closest('#p-'+t))setTool(drawTool)}$$('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===t));$$('.pane').forEach(p=>p.classList.toggle('show',p.id==='p-'+t));
  if(t==='cam')listCams();
  if(!SC)return;if(t==='layers')updMP();if(t==='proj')projInfo()}
$$('.tabs button').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.tab)));

