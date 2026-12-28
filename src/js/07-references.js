/* ---------- reference layers ---------- */
const RT=new Map();let refTok=0;
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const layers=()=>SC&&Array.isArray(SC.refs)?SC.refs:[];
const selLayer=()=>layers().find(l=>l.id===SC.refSel)||null;
function rtOf(l){let r=RT.get(l.id);if(!r){r={cache:new Map(),pend:new Map(),urls:new Map(),vthumbs:[],vid:null,url:null,last:null,tok:0};RT.set(l.id,r)}return r}
function clearRT(r){if(!r)return;r.tok=-1;for(const u of r.urls.values())URL.revokeObjectURL(u);r.urls.clear();r.vthumbs.forEach(u=>u&&URL.revokeObjectURL(u));r.vthumbs=[];
  for(const b of r.cache.values())b.close&&b.close();r.cache.clear();if(r.vid){r.vid.pause();r.vid.removeAttribute('src');r.vid.load()}r.snap=null;r.snapOk=false;if(r.url)URL.revokeObjectURL(r.url)}
function clearRefs(){for(const r of RT.values())clearRT(r);RT.clear();lastRef=null}
async function migrateRefs(sc){if(!Array.isArray(sc.refs)){sc.refs=[];delete sc.ref}}
async function loadRefs(){clearRefs();const sid=SC.id;await migrateRefs(SC);if(!SC||SC.id!==sid)return;if(!selLayer()&&layers().length)SC.refSel=layers()[layers().length-1].id;
  for(const l of layers())initLayer(l);syncRef();renderTL()}
async function initLayer(l){
  const r=rtOf(l),sid=SC.id;r.tok=++refTok;
  if(l.kind==='video'){const m=await DB.get('blobs',`rv:${sid}:${l.id}`);if(!m||!SC||SC.id!==sid)return;
    const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';r.url=URL.createObjectURL(m.blob);v.src=r.url;r.vid=v;
    m.blob.arrayBuffer().then(b=>actx().decodeAudioData(b)).then(ab=>{if(rtOf(l)===r)r.abuf=ab;syncRef()}).catch(()=>{});/* its sound, if it has one */
    /* keep the last decoded picture: while the video seeks to the next frame it has none to give, and the layer would blink */
    const snap=()=>{try{const w=v.videoWidth,h=v.videoHeight;if(!w||r.vid!==v)return;const c=r.snap||(r.snap=document.createElement('canvas'));if(c.width!==w||c.height!==h){c.width=w;c.height=h}c.getContext('2d').drawImage(v,0,0);r.snapOk=true}catch(e){}};
    v.addEventListener('seeked',snap);v.addEventListener('loadeddata',snap);
    v.addEventListener('loadedmetadata',()=>{if(SC&&SC.id===sid){if(l.dur!==v.duration){l.dur=v.duration;saveScene()}renderTL();syncRef();loadLayerThumbs(l)}},{once:true})}
  else loadLayerThumbs(l);
}
function refLen(l){if(l.loop)return 0;const off=l.offset||0;
  if(l.kind==='seq')return l.count>1?Math.max(0,l.count*Math.max(1,l.step)-off):0;
  return l.dur&&isFinite(l.dur)?Math.max(0,Math.round(l.dur*SC.fps)-off):0}
/* how far the scene reaches past the shot frames: the reference video (or pictures) first; with none, the audio track */
function refLenEx(){if(!SC)return 0;let m=0;for(const l of layers())m=Math.max(m,refLen(l));if(!m&&A.buf)m=Math.max(0,Math.ceil((A.buf.duration+(SC.audioOffset||0))*SC.fps));return m}
function sceneEx(){return Math.max(exAt(len()),refLenEx())}
const getRefBmp=(l,i)=>{const r=rtOf(l),sid=SC.id;return lru(r.cache,r.pend,40,i,()=>DB.get('blobs',`rs:${sid}:${l.id}:${i}`).then(x=>x?createImageBitmap(x.prev):null))};
const EYE_ON='<svg class="li" viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',EYE_OFF='<svg class="li" viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.1 3.9M6.3 6.3A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.2-1.5"/></svg>';
/* the kind icon of a lane: on hover an arrow, a click folds the lane to a thin strip or opens it again */
const AR_UP='<svg class="li ar" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',AR_DN='<svg class="li ar" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
const kindBtn=(icon,min,what)=>`<span class="kind" data-min="1" title="${min?'Open':'Fold'} this ${what}"><svg class="li ki"><use href="#i-${icon}"/></svg>${min?AR_UP:AR_DN}</span>`;
function renderRefTracks(){
  const box=$('#rtracks'),hb=$('#hRefs'),L=layers();if(!SC||!L.length){box.innerHTML='';hb.innerHTML='';return}
  const CW=CWe(),W=tlW();let th='',hh='';
  for(const l of [...L].reverse()){
    let c='';const off=l.offset||0;
    if(l.kind==='seq'){const st=Math.max(1,l.step),n=l.count;
      if(n===1)c=`<div data-r="0" style="left:0;width:${W}px;background-size:auto 100%;background-repeat:repeat-x"></div>`;
      else{const cnt=l.loop?Math.ceil((sceneEx()+off)/st)+1:n;
        for(let k=0;k<cnt&&k<20000;k++){const i=l.loop?k%n:k,e=k*st-off;if(e+st<=0)continue;const e1=Math.max(0,e),x=e1===liveEx()?e1*CW:xOf(e1),x2=xEnd(e+st);if(x>W)break;c+=`<div data-r="${i}" style="left:${x}px;width:${x2-x}px"></div>`}}}
    else if(l.dur&&isFinite(l.dur)){const N=Math.min(3000,Math.ceil(l.dur*SC.fps));
      for(let k=0;k<N;k++){const e=k-off;if(e<0)continue;const x=e===liveEx()?e*CW:xOf(e),x2=xEnd(e+1);if(x>W)break;c+=`<div data-v="${k}" style="left:${x}px;width:${x2-x}px"></div>`}}
    th+=`<div class="rtrack${l.min?' min':''}${l.on?'':' off'}${l.id===SC.refSel?' rsel':''}" data-l="${l.id}" style="width:${W}px"><div class="rtCells">${c}</div></div>`;
    hh+=`<div class="lh hRef${l.min?' min':''}" data-l="${l.id}" title="${esc(l.name)}"><span class="eye${l.on?'':' off'}" data-eye="1" title="${l.on?'Hide':'Show'} this reference (R)">${l.on?EYE_ON:EYE_OFF}</span>${kindBtn(l.kind==='video'?'film':'image',l.min,'reference lane')}</div>`;
  }
  box.innerHTML=th;hb.innerHTML=hh;fillRefThumbs();
}
function fillRefThumbs(){
  for(const t of $('#rtracks').children){const r=RT.get(t.dataset.l);if(!r)continue;
    for(const c of t.firstChild.children){if(c.style.backgroundImage)continue;const u=c.dataset.r!=null?r.urls.get(+c.dataset.r):r.vthumbs[+c.dataset.v];if(u)c.style.backgroundImage=`url(${u})`}}
}
async function loadLayerThumbs(l){
  const r=rtOf(l),tok=r.tok,sid=SC.id;
  if(l.kind==='seq'){for(let i=0;i<l.count;i++){if(r.tok!==tok)return;if(!r.urls.has(i)){const x=await DB.get('blobs',`rs:${sid}:${l.id}:${i}`);if(x&&r.tok===tok)r.urls.set(i,URL.createObjectURL(x.prev))}if(i%10===9)fillRefThumbs()}fillRefThumbs();return}
  if(!r.url)return;const v=document.createElement('video');v.muted=true;v.preload='auto';v.src=r.url;
  await new Promise(ok=>{v.onloadeddata=ok;v.onerror=ok});if(r.tok!==tok||!v.duration)return;
  const c=document.createElement('canvas');c.height=72;c.width=Math.max(1,Math.round(72*v.videoWidth/v.videoHeight));const g=c.getContext('2d'),fps=SC.fps,N=Math.min(3000,Math.ceil(v.duration*fps));
  for(let k=0;k<N;k++){if(r.tok!==tok||!SC||SC.id!==sid)return;
    await new Promise(ok=>{v.onseeked=ok;v.currentTime=Math.min(v.duration-0.01,(k+0.5)/fps)});g.drawImage(v,0,0,c.width,c.height);
    try{r.vthumbs[k]=URL.createObjectURL(await toBlob(c,'image/jpeg',.7))}catch(e){}if(k%8===7)fillRefThumbs()}
  fillRefThumbs();v.removeAttribute('src');v.load();
}
$('#hRefs').addEventListener('click',e=>{const b=e.target.closest('.hRef');if(!b)return;const l=layers().find(x=>x.id===b.dataset.l);if(!l)return;
  if(e.target.closest('[data-eye]')){l.on=!l.on;saveScene();renderTL();syncRef();return}if(e.target.closest('[data-min]')){l.min=!l.min;saveScene();renderTL()}});
$('#rtracks').addEventListener('click',e=>{const t=e.target.closest('.rtrack');if(!t)return;SC.refSel=t.dataset.l;saveScene();syncRef();renderRefTracks()});
function layerInfo(l){const r=RT.get(l.id);return l.kind==='seq'?`${l.count} image${l.count===1?'':'s'}`:`video${l.dur?' · '+l.dur.toFixed(1)+' s':''}`}
function renderRefList(){
  const box=$('#refList');box.textContent='';
  for(const l of [...layers()].reverse()){
    const row=document.createElement('div');row.className='rl'+(l.id===SC.refSel?' sel':'');row.dataset.l=l.id;
    row.innerHTML=`<input type="checkbox" class="rlv" title="Show this layer"><svg class="li"><use href="#i-${l.kind==='video'?'film':'image'}"/></svg><span class="rn"></span><button class="rlu" title="Move up">▲</button><button class="rld" title="Move down">▼</button>`;
    row.querySelector('.rlv').checked=!!l.on;row.querySelector('.rn').textContent=l.name;row.querySelector('.rn').title=l.name+' · '+layerInfo(l);box.append(row)}
}
$('#refList').addEventListener('click',e=>{
  const row=e.target.closest('.rl');if(!row)return;const L=layers(),i=L.findIndex(x=>x.id===row.dataset.l);if(i<0)return;
  if(e.target.classList.contains('rlv')){L[i].on=e.target.checked;saveScene();syncRef();renderTL();return}
  if(e.target.closest('.rlu')){if(i<L.length-1){[L[i],L[i+1]]=[L[i+1],L[i]];saveScene();syncRef();renderTL()}return}
  if(e.target.closest('.rld')){if(i>0){[L[i],L[i-1]]=[L[i-1],L[i]];saveScene();syncRef();renderTL()}return}
  SC.refSel=L[i].id;saveScene();syncRef();renderRefTracks();
});
/* which picture of a sequence layer is shown at timeline position e (-1: none) */
function seqIdx(l,e){let i=Math.floor((e+(l.offset||0))/Math.max(1,l.step));if(l.loop)i=((i%l.count)+l.count)%l.count;else if(l.count===1)i=0;else if(i<0||i>=l.count)return -1;return i}
/* Reference panel: the file name of the picture under the playhead, for the selected sequence layer */
let refNowKey='';
function refNow(e){const el=$('#refNow');if(!el)return;const l=selLayer();let t='';
  if(l&&l.kind==='seq'&&l.count>1){const i=seqIdx(l,e);t=i<0?'No picture here':`${i+1} of ${l.count}${l.files&&l.files[i]?' · '+l.files[i]:''}`}
  const k=(l?l.id:'')+'|'+t;if(k===refNowKey)return;refNowKey=k;el.textContent=t;el.title=t;el.hidden=!t}
function drawLayer(l,r,e){
  const rt=rtOf(l);let src=null;const pos=e+(l.offset||0);
  if(l.kind==='seq'){const i=seqIdx(l,e);if(i<0)return;
    src=getRefBmp(l,i);if(src)rt.last=src;else src=rt.last}
  else{const v=rt.vid;if(!v)return;const dur=v.duration||0;let t=(Math.floor(pos)+.5)/SC.fps;/* the middle of the frame: seeking to its very start can land on the frame before */if(l.loop&&dur)t=((t%dur)+dur)%dur;else if(t<0||(dur&&t>dur))return;
    if(!v.seeking&&Math.abs(v.currentTime-t)>.4/SC.fps)v.currentTime=t;src=rt.snapOk?rt.snap:v.readyState>=2?v:null}
  if(!src)return;
  const sw=src.videoWidth||src.width,sh=src.videoHeight||src.height;if(!sw)return;
  const k=Math.min(r.w/sw,r.h/sh)*l.scale/100,w=sw*k,h=sh*k;
  vx.save();vx.beginPath();vx.rect(r.x,r.y,r.w,r.h);vx.clip();
  vx.globalAlpha=l.op/100;if(l.blend==='diff')vx.globalCompositeOperation='difference';
  vx.translate(r.x+r.w/2+l.x/100*r.w,r.y+r.h/2+l.y/100*r.h);vx.rotate(l.rot*Math.PI/180);if(l.fx||l.fy)vx.scale(l.fx?-1:1,l.fy?-1:1);
  try{vx.drawImage(src,-w/2,-h/2,w,h)}catch(err){rt.last=null}
  vx.restore();
}
function drawRefs(r,e){for(const l of layers())if(l.on&&l.op>0)drawLayer(l,r,e);refNow(e)}
function syncRef(){
  if(!SC)return;renderRefList();const l=selLayer();$('#refSettings').style.display=l?'flex':'none';$('#bRefDel').disabled=!l;
  if(!l)return;
  $('#refInfo').textContent=`${l.name} · ${layerInfo(l)}`;
  $$('[data-ref]').forEach(el=>{const k=el.dataset.ref;if(el.type==='checkbox')el.checked=k==='sound'?l.sound!==false:!!l[k];else if(document.activeElement!==el)el.value=l[k]});
  {const r=RT.get(l.id);$('#refSoundRow').hidden=l.kind!=='video';$('#refNoSound').textContent=r&&r.abuf?'':'(no sound found in this video)'}
  $$('[data-rout]').forEach(el=>el.textContent=+(+l[el.dataset.rout]).toFixed(1));
  $('#bRefMove').classList.toggle('on',S.refMove);$('#bRefFx').classList.toggle('on',!!l.fx);$('#bRefFy').classList.toggle('on',!!l.fy);
}
function setRef(k,v){const l=selLayer();if(!l)return;l[k]=v;saveScene();syncRef();if(['offset','step','loop','on'].includes(k))renderTL()}
$$('[data-ref]').forEach(el=>{const k=el.dataset.ref;
  el.addEventListener(el.type==='checkbox'||el.tagName==='SELECT'||el.type==='number'?'change':'input',()=>{
    let v=el.type==='checkbox'?el.checked:el.value;if(typeof REFDEF[k]==='number'){v=Number(v);if(!isFinite(v))return;if(k==='step')v=clamp(Math.round(v),1,24);if(el.min!==''&&el.max!=='')v=clamp(v,+el.min,+el.max)}setRef(k,v)})});
$('#bRefReset').addEventListener('click',()=>{const l=selLayer();if(!l)return;Object.assign(l,{x:0,y:0,scale:100,rot:0,fx:false,fy:false});saveScene();syncRef()});
$('#bRefFx').addEventListener('click',()=>{const l=selLayer();if(!l)return toast('Select a reference layer first');setRef('fx',!l.fx)});
$('#bRefFy').addEventListener('click',()=>{const l=selLayer();if(!l)return toast('Select a reference layer first');setRef('fy',!l.fy)});
$('#bRefMove').addEventListener('click',()=>{if(!selLayer())return toast('Select a reference layer first');S.refMove=!S.refMove;if(S.refMove&&drawTool)setTool(drawTool);if(S.refMove&&!selLayer().on)setRef('on',true);$('#stage').classList.toggle('move',S.refMove);syncRef()});
let refDrag=null;
vc.addEventListener('pointerdown',e=>{const l=selLayer();if(!S.refMove||!l)return;vc.setPointerCapture(e.pointerId);refDrag={x:e.clientX,y:e.clientY,R:{...l}}});
vc.addEventListener('pointermove',e=>{const l=selLayer();if(!refDrag||!l)return;const d=devicePixelRatio||1,dx=e.clientX-refDrag.x,dy=e.clientY-refDrag.y;
  if(e.shiftKey)l.rot=clamp(Math.round(refDrag.R.rot+dx/2),-180,180);
  else{l.x=clamp(+(refDrag.R.x+dx*d/viewRect.w*100).toFixed(1),-100,100);l.y=clamp(+(refDrag.R.y+dy*d/viewRect.h*100).toFixed(1),-100,100)}syncRef()});
vc.addEventListener('pointerup',()=>{if(refDrag){refDrag=null;saveScene()}});
vc.addEventListener('wheel',e=>{const l=selLayer();if(!S.refMove||!l||e.ctrlKey||e.metaKey)return;e.preventDefault();l.scale=clamp(Math.round(l.scale*Math.pow(1.0015,-e.deltaY)),10,400);syncRef();saveScene()},{passive:false});
async function delLayerData(sid,l){if(l.kind==='seq')for(let i=0;i<(l.count||0);i++)await DB.del('blobs',`rs:${sid}:${l.id}:${i}`);await DB.del('blobs',`rv:${sid}:${l.id}`)}
async function delAllRefs(sc){for(const l of sc.refs||[])await delLayerData(sc.id,l);const m=null;if(m){await DB.del('blobs','ref:'+sc.id)}}
async function zipImages(file){const zr=await readZip(file),names=zr.names.filter(n=>extType(n)&&!n.endsWith('/')).sort(natural),out=[];
  for(const n of names){const b=await zr.get(n);out.push(new File([b],n.split('/').pop(),{type:extType(n)}))}return out}
function addLayer(l){(SC.refs||(SC.refs=[])).push(l);SC.refSel=l.id;saveScene();initLayer(l);syncRef();renderTL();showTab('ref')}
async function setRefImages(files){
  files=[...files];const zip=files.find(f=>/\.zip$/i.test(f.name));
  try{
    if(zip)files=await zipImages(zip);
    files=files.filter(f=>(f.type||extType(f.name)).startsWith('image/')).sort((a,b)=>natural(a.name,b.name));
    if(!files.length)return toast('No images found');
    const sid=SC.id,lid=uid();
    for(let i=0;i<files.length;i++){setBusy(`Loading reference ${i+1} of ${files.length}`,i/files.length);
      const bmp=await createImageBitmap(files[i]);const prev=await toBlob(scaled(bmp,bmp.width,bmp.height,1280),'image/jpeg',.85);bmp.close();await DB.put('blobs',{prev},`rs:${sid}:${lid}:${i}`)}
    addLayer({...REFDEF,id:lid,kind:'seq',count:files.length,files:files.map(f=>f.name),name:files.length>1?`${files[0].name} … (${files.length})`:files[0].name,min:false});
    toast(`Reference layer added: ${files.length} image${files.length>1?'s':''}`);
  }catch(e){toast('Could not load reference: '+e.message)}finally{hideBusy()}
}
async function setRefVideo(file){
  const lid=uid();await DB.put('blobs',{blob:file,name:file.name},`rv:${SC.id}:${lid}`);
  addLayer({...REFDEF,id:lid,kind:'video',count:0,name:file.name,min:false});toast('Reference video added');
}
$('#bRefImg').addEventListener('click',()=>$('#fRefImg').click());
$('#bRefVid').addEventListener('click',()=>$('#fRefVid').click());
$('#fRefImg').addEventListener('change',e=>{const fs=[...e.target.files];e.target.value='';if(fs.length)setRefImages(fs)});
$('#fRefVid').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)setRefVideo(f)});
$('#bRefDel').addEventListener('click',async()=>{const l=selLayer();if(!l)return;
  const o=await ask(`Remove reference “${l.name}”?`,[{type:'note',text:'The layer and its images or video are removed from this scene.'}],'Remove');if(!o)return;
  await delLayerData(SC.id,l);clearRT(RT.get(l.id));RT.delete(l.id);SC.refs=layers().filter(x=>x!==l);SC.refSel=layers().length?layers()[layers().length-1].id:null;
  S.refMove=false;$('#stage').classList.remove('move');saveScene();syncRef();renderTL()});

