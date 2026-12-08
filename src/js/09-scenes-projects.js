/* ---------- scenes ---------- */
const newSceneObj=name=>({id:uid(),projectId:null,name,fps:12,frames:[],inP:null,outP:null,audioOffset:0,capCount:0,w:0,h:0,created:Date.now(),ref:{...REFDEF}});
let saveT=null;
function saveScene(){clearTimeout(saveT);const s=SC;saveT=setTimeout(()=>{saveT=null;DB.put('scenes',s).catch(e=>toast('Save error: '+e.message))},250)}
function flushSave(){if(saveT){clearTimeout(saveT);saveT=null;return DB.put('scenes',SC)}return Promise.resolve()}
function renderScenes(){const sel=$('#scenesel');sel.textContent='';for(const s of projScenes()){const o=document.createElement('option');o.value=s.id;o.textContent=s.name;sel.append(o)}sel.value=SC.id}
async function openScene(s){
  if(SC)await flushSave();stopPlay();SC=s;s.ref={...REFDEF,...(s.ref||{})};
  if(PR){PR.lastScene=s.id;saveProj()}
  S.pos=s.frames.length;S.sel.clear();S.anchor=null;S.insAt=null;SET.insert=false;undoS=[];redoS=[];clearCache();
  $('#fps').value=s.fps;
  renderScenes();renderTL();renderXS();loadThumbs();syncRef();
  await Promise.all([loadAudio(),loadDraw(),loadRefs()]);drawWave();liveSt=null;tplCache.key='';if(S.markTool)setMarkTool(false);stInfo();
}
async function newScene(name){const s=newSceneObj(name);s.projectId=PR.id;s.fps=PR.fps||12;scenes.push(s);await DB.put('scenes',s);await openScene(s)}
$('#scenesel').addEventListener('change',e=>{const s=scenes.find(x=>x.id===e.target.value);if(s)openScene(s)});
async function addScene(){const o=await ask('Add scene',[{name:'name',label:'Name',value:'Scene '+(projScenes().length+1)},{name:'fps',label:'Frames per second',type:'number',value:SC?SC.fps:12,min:1,max:60}],'Create');
  if(!o)return;const s=newSceneObj(o.name.trim()||'Scene');s.projectId=PR.id;s.fps=clamp(o.fps||12,1,60);scenes.push(s);await DB.put('scenes',s);await openScene(s);toast(`Scene “${s.name}” created`)}
async function renameScene(){const o=await ask('Rename scene',[{name:'name',label:'Name',value:SC.name}],'Save');if(!o||!o.name.trim())return;SC.name=o.name.trim();saveScene();renderScenes()}
async function dupScene(){
  await flushSave();const src=SC,s=JSON.parse(JSON.stringify(src));s.id=uid();s.created=Date.now();s.name=src.name+' copy';
  try{setBusy('Duplicating scene…',.2);
    for(const k of ['audio:','draw:']){const r=await DB.get('blobs',k+src.id);if(r)await DB.put('blobs',r,k+s.id)}
    for(const l of s.refs||[]){if(l.kind==='seq')for(let i=0;i<(l.count||0);i++){const r=await DB.get('blobs',`rs:${src.id}:${l.id}:${i}`);if(r)await DB.put('blobs',r,`rs:${s.id}:${l.id}:${i}`)}else{const r=await DB.get('blobs',`rv:${src.id}:${l.id}`);if(r)await DB.put('blobs',r,`rv:${s.id}:${l.id}`)}}
    scenes.push(s);await DB.put('scenes',s);hideBusy();await openScene(s);toast(`Duplicated as “${s.name}”`);
  }catch(e){hideBusy();toast('Could not duplicate: '+e.message)}
}
async function deleteScene(){
  const o=await ask('Delete scene “'+SC.name+'”?',[{type:'note',text:`All ${len()} frames of this scene, its audio, drawing and reference will be deleted. This cannot be undone. If you need a copy, save the project or export first.`+(projScenes().length===1?' This is the only scene in the project, so a new empty scene will be created.':'')}],'Delete');
  if(!o)return;const id=SC.id,name=SC.name;clearRefs();await delAllRefs(SC);for(const k of ['audio:','draw:'])await DB.del('blobs',k+id);await DB.del('scenes',id);
  scenes=scenes.filter(s=>s.id!==id);SC=null;const rest=projScenes();if(!rest.length)await newScene('Scene 1');else await openScene(rest[rest.length-1]);toast(`Scene “${name}” deleted`);
}
const smenu=$('#sceneMenu'),pmenu=$('#projMenu');
function closeMenus(){$$('.menu').forEach(m=>m.hidden=true)}
const anyMenu=()=>$$('.menu').some(m=>!m.hidden);
$('#bSceneMenu').addEventListener('click',e=>{e.stopPropagation();const o=smenu.hidden;closeMenus();smenu.hidden=!o});
$('#bProjMenu').addEventListener('click',e=>{e.stopPropagation();const o=pmenu.hidden;closeMenus();pmenu.hidden=!o;updUiMenu()});
document.addEventListener('pointerdown',e=>{if(anyMenu()&&!e.target.closest('.mwrap'))closeMenus()});
smenu.addEventListener('click',e=>{const b=e.target.closest('[data-sm]');if(!b)return;closeMenus();({add:addScene,dup:dupScene,ren:renameScene,del:deleteScene})[b.dataset.sm]()});
function updUiMenu(){for(const m of ['text','icons','both'])pmenu.querySelector(`[data-pm=ui-${m}]`).classList.toggle('chk',SET.ui===m);pmenu.querySelector('[data-pm=hints]').classList.toggle('chk',!!SET.hints)}
pmenu.addEventListener('click',e=>{const b=e.target.closest('[data-pm]');if(!b)return;const a=b.dataset.pm;
  if(a==='ui'){e.stopPropagation();$('#uiMenu').hidden=!$('#uiMenu').hidden;return}
  closeMenus();
  if(a.startsWith('ui-')){SET.ui=a.slice(3);saveSet();syncUI();lastDrawRect='';setTimeout(drawRuler,30);return}
  if(a==='hints'){setOpt('hints',!SET.hints);return}
  ({new:()=>showSplash(),open:()=>$('#fProj').click(),import:()=>{if(SC)$('#fImg').click()},save:exportProject,settings:openProjSettings,timeline:()=>{syncUI();$('#dTl').showModal()},
    phone:()=>$('#dPhone').showModal(),keys:()=>$('#help').showModal(),help:()=>$('#dHelpDoc').showModal(),about:()=>$('#dAbout').showModal()})[a]();
});

/* ---------- projects ---------- */
const VERSION='0.9.4';
const BUILDS=[
  ['0.9.4','2026-12-08','Stabilize by registration marks: set 1–3 marks on a shot frame, every frame is aligned (shift and rotation) with a Stab on/off view (S), live offset read-out and aligned live view, “!” on frames to check, Alt + arrows to nudge by hand, optional stabilization in export'],
  ['0.9.3','2026-12-08','Export names Project_sc01_0001.png / Project_sc01_v01.mp4 with an optional new version on every export and a live preview of the name; project size in Project settings and Purge unused data (deleted frames and leftovers); videos now use standard BT.709 TV-range colour for editors; Scene menu next to Project'],
  ['0.9.2','2026-12-08','New logo (red tile with viewfinder corners and a hold sign); Version history only in About; selected frames outlined again on the timeline; source code split into parts on GitHub, built into one file'],
  ['0.9.1','2026-12-07','Play backwards button (Shift+Space); new First / Back / Fwd icons; a frame with a longer exposure shows its picture once with a grey hold area; thinner drawing lines (max size halved); smaller slider knobs; compact About with a separate Version history; star marks on frames with colour and comment (B)'],
  ['0.9.0','2026-12-06','New name Holdframe with a logo and the version under it; Motion path guide (path split into planned frames, easing presets and a custom curve editor with spacing chart); video export uses the real shot size, allows upscaling and warns when the camera gives less than chosen; MP4/MOV files made more compatible with editors (edit list, pixel aspect, bit-rate box, composition offsets)'],
  ['0.8.1','2026-12-06','Tools panel name; LIVE can be dragged back to the end (drop on the right half of a frame or after the last frame); camera name shown and list refreshed when cameras connect'],
  ['0.8.0','2026-12-06','Several reference layers with their own tracks, reference video split into frames, movable LIVE frame with a lock, view zoom and pan (Fit / Custom / 1:1), Onion skin button with next frames, ×1 ×2 ×3 exposure buttons, Inspector panel, softer interface colours'],
  ['0.7.0','2026-12-06','Reference track above the frames, layer icons on the timeline, compact scale controls, scene totals in the counter, descriptions as (i) tooltips with a switch in the Project menu, top bar always icons + text'],
  ['0.6.0','2026-12-06','Reference track on the timeline (scene length follows the reference, minimize / maximize), editable Bézier curves, playing only the selected frames, Import frames and Buttons moved into the Project menu, quieter timeline scale controls'],
  ['0.5.0','2026-12-05','Projects with scenes, start screen (new / recent / open), Project menu, timeline zoom limited by frame proportions, icons + text by default'],
  ['0.4.0','2026-12-05','Keying soft proof, timeline height, collapsible panel, full-screen dock, icon buttons'],
  ['0.3.0','2026-12-05','Timeline zoom, ruler and playhead scrubbing, histogram, unified Export, Scene menu'],
  ['0.2.0','2026-12-04','English interface, MP4 / MOV export with sound, reference layer'],
  ['0.1.0','2026-12-04','First version: capture, onion skin, playback, timeline, X-Sheet, audio, PNG export']];
let projects=[],PR=null,projSaveT=null,npDir=null;
const projScenes=()=>scenes.filter(s=>PR&&s.projectId===PR.id).sort((a,b)=>a.created-b.created);
function saveProj(){if(!PR)return;clearTimeout(projSaveT);const p=PR;projSaveT=setTimeout(()=>{projSaveT=null;DB.put('projects',p).catch(e=>toast('Could not save project settings: '+e.message))},300)}
const newProjObj=(name,res,fps,dir)=>({id:uid(),name,res,fps,dir:dir||null,created:Date.now(),opened:Date.now(),lastScene:null});
function updProjUI(){const el=$('#projName');el.textContent=PR?PR.name:'';el.title=PR?`${PR.name} · ${PR.res.replace('x','×')} · ${PR.fps} fps${PR.dir?' · folder: '+PR.dir.name:''}`:'';document.title=PR?`${PR.name} — Holdframe`:'Holdframe';updDir()}
async function openProject(p){
  if(SC)await flushSave();stopPlay();
  PR=p;p.opened=Date.now();await DB.put('projects',p);
  if(p.res&&SET.res!==p.res){SET.res=p.res;saveSet();syncUI();if(stream)startCam()}
  SC=null;const list=projScenes();
  if(!list.length)await newScene('Scene 1');else await openScene(list.find(s=>s.id===p.lastScene)||list[list.length-1]);
  updProjUI();hideSplash();
}
const fmtAgo=t=>{const m=(Date.now()-t)/60000;if(m<1)return'just now';if(m<60)return Math.round(m)+' min ago';const h=m/60;if(h<24)return Math.round(h)+' h ago';const d=h/24;if(d<30)return Math.round(d)+' days ago';return new Date(t).toLocaleDateString()};
function uniqName(base){let n=base,i=2;while(projects.some(p=>p.name===n))n=`${base} ${i++}`;return n}
function showSplash(){
  $('#spClose').hidden=!PR&&!projects.length;
  $('#npName').value=uniqName('Project '+(projects.length+1));$('#npRes').value=PR?PR.res:SET.res;$('#npFps').value=PR?PR.fps:12;npDir=null;updNpDir();
  $('#npNote').textContent=window.showDirectoryPicker?'With a folder, every shot is also saved there as a PNG, and Save project writes the project file there. Without one, the project lives in this browser.':'Folders on disk need Chrome or Edge. The project will be kept in this browser — use Save project to keep a copy.';
  $('#npDirBtn').disabled=!window.showDirectoryPicker;
  renderRecent();$('#spVer').textContent='version '+VERSION;$('#splash').hidden=false;closeMenus();setTimeout(()=>{$('#npName').focus();$('#npName').select()},50);
}
function hideSplash(){$('#splash').hidden=true}
function closeSplash(){if(PR){hideSplash();return}const p=[...projects].sort((a,b)=>b.opened-a.opened)[0];if(p)openProject(p)}
function renderRecent(){
  const box=$('#recent');box.textContent='';const list=[...projects].sort((a,b)=>b.opened-a.opened);
  if(!list.length){box.innerHTML='<p class="hint">No projects yet. Create one, or open a project file.</p>';return}
  for(const p of list){const ss=scenes.filter(s=>s.projectId===p.id),fr=ss.reduce((a,s)=>a+s.frames.length,0);
    const b=document.createElement('button');b.className='rp'+(PR&&PR.id===p.id?' cur':'');
    const t=document.createElement('b');t.textContent=p.name;const m=document.createElement('span');
    m.textContent=`${(p.res||'').replace('x','×')} · ${p.fps} fps · ${ss.length} scene${ss.length===1?'':'s'} · ${fr} frame${fr===1?'':'s'} · opened ${fmtAgo(p.opened)}${p.dir?' · folder: '+p.dir.name:''}`;
    b.append(t,m);b.addEventListener('click',()=>openProject(p));box.append(b)}
}
function updNpDir(){$('#npDir').textContent=npDir?npDir.name:'Browser storage only';$('#npDirOff').hidden=!npDir}
async function createProject(){
  const name=$('#npName').value.trim()||'Untitled',fps=clamp(Math.round(+$('#npFps').value)||12,1,60),res=$('#npRes').value;
  const p=newProjObj(name,res,fps,npDir);projects.push(p);await DB.put('projects',p);await openProject(p);toast(`Project “${name}” created`);
}
$('#npCreate').addEventListener('click',createProject);
$('#npName').addEventListener('keydown',e=>{if(e.key==='Enter')createProject()});
$('#npDirBtn').addEventListener('click',async()=>{try{npDir=await showDirectoryPicker({mode:'readwrite',id:'sf-project'});updNpDir()}catch(e){if(e.name!=='AbortError')toast(e.message)}});
$('#npDirOff').addEventListener('click',()=>{npDir=null;updNpDir()});
$('#spOpen').addEventListener('click',()=>$('#fProj').click());
$('#spClose').addEventListener('click',closeSplash);
function openProjSettings(){
  if(!PR)return;$('#psName').value=PR.name;$('#psRes').value=PR.res;$('#psFps').value=PR.fps;updPsDir();projInfo();$('#dProj').showModal();
}
function updPsDir(){$('#psDir').textContent=PR.dir?PR.dir.name:'Browser storage only';$('#psDirOff').hidden=!PR.dir;$('#psDirBtn').disabled=!window.showDirectoryPicker}
$('#psName').addEventListener('change',()=>{const v=$('#psName').value.trim();if(v){PR.name=v;saveProj();updProjUI()}});
$('#psRes').addEventListener('change',()=>{setOpt('res',$('#psRes').value)});
$('#psFps').addEventListener('change',()=>{PR.fps=clamp(Math.round(+$('#psFps').value)||12,1,60);$('#psFps').value=PR.fps;saveProj();updProjUI()});
$('#psDirBtn').addEventListener('click',async()=>{try{PR.dir=await showDirectoryPicker({mode:'readwrite',id:'sf-project'});saveProj();updPsDir();updProjUI();toast('Shots will also be saved to “'+PR.dir.name+'”')}catch(e){if(e.name!=='AbortError')toast(e.message)}});
$('#psDirOff').addEventListener('click',()=>{PR.dir=null;saveProj();updPsDir();updProjUI()});
$('#psDel').addEventListener('click',deleteProject);
async function deleteProject(){
  const list=projScenes(),fr=list.reduce((a,s)=>a+s.frames.length,0);
  const o=await ask(`Delete project “${PR.name}”?`,[{type:'note',text:`All ${list.length} scene${list.length===1?'':'s'} and ${fr} frames stored in this browser will be deleted. This cannot be undone.${PR.dir?' Files already written to the project folder on disk stay there.':''}`}],'Delete project');
  if(!o)return;$('#dProj').close();setBusy('Deleting project…',.3);
  try{clearRefs();for(const s of list){await delAllRefs(s);for(const k of ['audio:','draw:'])await DB.del('blobs',k+s.id);await DB.del('scenes',s.id)}
    const id=PR.id,name=PR.name;await DB.del('projects',id);scenes=scenes.filter(s=>s.projectId!==id);projects=projects.filter(p=>p.id!==id);
    stopPlay();PR=null;SC=null;tl.innerHTML='';updProjUI();try{await gc()}catch(e){}hideBusy();showSplash();toast(`Project “${name}” deleted`);
  }catch(e){hideBusy();toast('Could not delete: '+e.message)}
}
$('#abVer').textContent='version '+VERSION;$('#hdVer').textContent='v'+VERSION;
$('#abHist').addEventListener('click',()=>{$('#dAbout').close();$('#dHist').showModal()});
{const t=$('#abBuilds');for(const [v,d,n] of BUILDS){const tr=t.insertRow();tr.insertCell().textContent=v;tr.insertCell().textContent=d;tr.insertCell().textContent=n}}
function setFps(v){v=clamp(Math.round(Number(v)||12),1,60);SC.fps=v;$('#fps').value=v;saveScene();drawWave();renderXS();updStat()}
$('#fps').addEventListener('change',e=>setFps(e.target.value));
const recSize=r=>{let n=0;if(r)for(const v of Object.values(r))if(v instanceof Blob)n+=v.size;return n};
const fmtSize=b=>b>=1073741824?(b/1073741824).toFixed(2)+' GB':b>=1048576?(b/1048576).toFixed(b<1048576*10?1:0)+' MB':Math.round(b/1024)+' KB';
async function storageScan(){
  await flushSave();const proj=new Set(projScenes().map(s=>s.id)),all=new Set(scenes.map(s=>s.id)),pf=new Set(),af=new Set();
  for(const s of scenes)for(const f of s.frames){af.add(f.id);if(proj.has(s.id))pf.add(f.id)}
  const r={frames:0,extras:0,junk:0,junkN:0,junkKeys:[]};
  for(const k of await DB.keys('blobs')){if(typeof k!=='string')continue;
    if(!k.includes(':')){if(pf.has(k))r.frames+=recSize(await DB.get('blobs',k));else if(!af.has(k)){r.junk+=recSize(await DB.get('blobs',k));r.junkN++;r.junkKeys.push(k)}continue}
    const [pre,sid]=k.split(':');if(!['audio','draw','rs','rv','ref'].includes(pre))continue;
    if(proj.has(sid))r.extras+=recSize(await DB.get('blobs',k));else if(!all.has(sid)){r.junk+=recSize(await DB.get('blobs',k));r.junkKeys.push(k)}}
  return r}
async function showSize(){$('#psSize').textContent='counting…';$('#psJunk').textContent='';
  const r=await storageScan();
  $('#psSize').textContent=fmtSize(r.frames+r.extras)+(r.extras?` (frames ${fmtSize(r.frames)}, references, sound and drawings ${fmtSize(r.extras)})`:'');
  $('#psJunk').textContent=r.junkKeys.length?`${fmtSize(r.junk)} can be freed${r.junkN?` (${r.junkN} deleted frame${r.junkN===1?'':'s'})`:''}`:'Nothing to purge';
  $('#psPurge').disabled=!r.junkKeys.length}
$('#psPurge').addEventListener('click',async()=>{
  const r=await storageScan();if(!r.junkKeys.length)return toast('Nothing to purge');
  const o=await ask('Purge unused data?',[{type:'note',text:`This permanently deletes ${r.junkN?`${r.junkN} frame${r.junkN===1?'':'s'} you removed from the timeline and `:''}data that no scene uses any more — ${fmtSize(r.junk)} in all, in every project in this browser. Undo history is cleared, so deleted frames can no longer be brought back. Files already written to a project folder on disk are not touched.`}],'Purge');
  if(!o)return;setBusy('Purging…',0);
  try{undoS=[];redoS=[];for(let i=0;i<r.junkKeys.length;i++){await DB.del('blobs',r.junkKeys[i]);if(i%20===0)setBusy('Purging…',i/r.junkKeys.length)}
    for(const k of r.junkKeys){const u=thumbs.get(k);if(u){URL.revokeObjectURL(u);thumbs.delete(k)}}
    toast(`Purged: ${fmtSize(r.junk)} freed`,5000)}catch(e){toast('Purge error: '+e.message)}finally{hideBusy()}
  projInfo()});
async function projInfo(){showSize();
  const list=projScenes(),fr=list.reduce((a,s)=>a+s.frames.length,0);
  $('#psInfo').textContent=`${list.length} scene${list.length===1?'':'s'} · ${fr} frames · current scene “${SC.name}”: ${len()} frames, ${SC.w?SC.w+'×'+SC.h:'size set by the first shot'}`;
  try{const e=await navigator.storage.estimate();$('#storeInfo').textContent=`Browser storage: ${(e.usage/1048576).toFixed(0)} MB used of ${(e.quota/1073741824).toFixed(1)} GB available`}catch(e){$('#storeInfo').textContent=''}
}

