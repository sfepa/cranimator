/* ---------- scenes ---------- */
const newSceneObj=name=>({id:uid(),projectId:null,name,fps:12,frames:[],inP:null,outP:null,audioOffset:0,capCount:0,w:0,h:0,created:Date.now(),refs:[]});
let saveT=null;
function saveScene(){clearTimeout(saveT);const s=SC;saveT=setTimeout(()=>{saveT=null;DB.put('scenes',s).catch(e=>toast('Save error: '+e.message))},250)}
function flushSave(){if(saveT){clearTimeout(saveT);saveT=null;return DB.put('scenes',SC)}return Promise.resolve()}
function renderScenes(){const sel=$('#scenesel');sel.textContent='';for(const s of projScenes()){const o=document.createElement('option');o.value=s.id;o.textContent=s.name;sel.append(o)}sel.value=SC.id}
async function openScene(s){
  if(SC)await flushSave();stopPlay();SC=s;if(!Array.isArray(s.refs))s.refs=[];s.frames.forEach(f=>delete f.pend);
  if(PR){PR.lastScene=s.id;saveProj()}
  S.pos=s.frames.length;S.sel.clear();S.anchor=null;S.insAt=null;SET.insert=false;undoS=[];redoS=[];clearCache();
  $('#fps').value=s.fps;
  renderScenes();renderTL();renderXS();loadThumbs();syncRef();
  await Promise.all([loadAudio(),loadDraw(),loadRefs()]);renderTL();liveSt=null;tplCache.key='';if(S.markTool)setMarkTool(false);stInfo();
}
/* every scene keeps its number (sc01, sc02 …) for its folders and file names, even when others are deleted */
function sceneNum(s){if(!s.num){const L=scenes.filter(x=>x.projectId===s.projectId&&x!==s);s.num=Math.max(0,...L.map(x=>x.num||0))+1}return s.num}
const scTag=s=>'sc'+String(sceneNum(s)).padStart(2,'0');
const projTag=p=>safeName(p?p.name:'Cranimator').replace(/\s+/g,'_');
function shotPath(kind,n,sc=SC,p=PR){const t=scTag(sc),k=kind==='import'?'import':'cap';return{dir:`${t}_${k}`,name:`${projTag(p)}_${t}_${k}_${String(n).padStart(4,'0')}.png`}}
async function newScene(name){const s=newSceneObj(name);s.projectId=PR.id;s.fps=PR.fps||12;sceneNum(s);scenes.push(s);await DB.put('scenes',s);await openScene(s)}
$('#scenesel').addEventListener('change',e=>{const s=scenes.find(x=>x.id===e.target.value);if(s)openScene(s)});
async function addScene(){const o=await ask('Add scene',[{name:'name',label:'Name',value:'Scene '+String(projScenes().length+1).padStart(2,'0')},{name:'fps',label:'Frames per second',type:'number',value:SC?SC.fps:12,min:1,max:60}],'Create');
  if(!o)return;const s=newSceneObj(o.name.trim()||'Scene');s.projectId=PR.id;s.fps=clamp(o.fps||12,1,60);sceneNum(s);scenes.push(s);await DB.put('scenes',s);await openScene(s);toast(`Scene “${s.name}” created`)}
async function renameScene(){const o=await ask('Rename scene',[{name:'name',label:'Name',value:SC.name}],'Save');if(!o||!o.name.trim())return;SC.name=o.name.trim();saveScene();renderScenes()}
async function dupScene(){
  await flushSave();const src=SC,s=JSON.parse(JSON.stringify(src));s.id=uid();s.created=Date.now();s.name=src.name+' copy';s.num=0;sceneNum(s);s.capCount=0;s.impCount=0;
  try{setBusy('Duplicating scene…',.2);
    for(const k of ['audio:','draw:']){const r=await DB.get('blobs',k+src.id);if(r)await DB.put('blobs',r,k+s.id)}
    for(const l of s.refs||[]){if(l.kind==='seq')for(let i=0;i<(l.count||0);i++){const r=await DB.get('blobs',`rs:${src.id}:${l.id}:${i}`);if(r)await DB.put('blobs',r,`rs:${s.id}:${l.id}:${i}`)}else{const r=await DB.get('blobs',`rv:${src.id}:${l.id}`);if(r)await DB.put('blobs',r,`rv:${s.id}:${l.id}`)}}
    scenes.push(s);await DB.put('scenes',s);hideBusy();await openScene(s);toast(`Duplicated as “${s.name}”`);
  }catch(e){hideBusy();toast('Could not duplicate: '+e.message)}
}
async function deleteScene(){
  const o=await ask('Delete scene “'+SC.name+'”?',[{type:'note',text:`All ${len()} frames of this scene, its audio, drawing and reference will be deleted. This cannot be undone. If you need a copy, save the project or export first.`+(projScenes().length===1?' This is the only scene in the project, so a new empty scene will be created.':'')}],'Delete');
  if(!o)return;const id=SC.id,name=SC.name;clearRefs();await delAllRefs(SC);for(const k of ['audio:','draw:'])await DB.del('blobs',k+id);await DB.del('scenes',id);
  scenes=scenes.filter(s=>s.id!==id);SC=null;const rest=projScenes();if(!rest.length)await newScene('Scene 01');else await openScene(rest[rest.length-1]);toast(`Scene “${name}” deleted`);
}
const smenu=$('#sceneMenu'),pmenu=$('#projMenu');
function closeMenus(){$$('.menu').forEach(m=>m.hidden=true)}
const anyMenu=()=>$$('.menu').some(m=>!m.hidden);
$('#bSceneMenu').addEventListener('click',e=>{e.stopPropagation();const o=smenu.hidden;closeMenus();smenu.hidden=!o});
$('#bProjMenu').addEventListener('click',e=>{e.stopPropagation();const o=pmenu.hidden;closeMenus();pmenu.hidden=!o;updUiMenu()});
document.addEventListener('pointerdown',e=>{if(anyMenu()&&!e.target.closest('.mwrap'))closeMenus()});
smenu.addEventListener('click',e=>{const b=e.target.closest('[data-sm]');if(!b)return;closeMenus();({add:addScene,dup:dupScene,ren:renameScene,del:deleteScene})[b.dataset.sm]()});
/* ---------- Preferences: settings of the program (pages on the left, their options on the right) ---------- */
function updUiMenu(){}
const NPKEYS=['res','fps','pframe','penColor','onion','onionN','onionNextN','cw','shortN','toggleHz','shutterSnd','delay','avg'];
const npDef=()=>({res:'1920x1080',fps:12,...PVIEW,...(SET.npDef||{})});
const npView=()=>{const d=npDef(),v={};for(const k in PVIEW)if(k in d)v[k]=d[k];return v};
function prPage(pg){$$('#prNav [data-pg]').forEach(b=>b.classList.toggle('on',b.dataset.pg===pg));$$('#dPrefs section[data-pg]').forEach(s=>s.hidden=s.dataset.pg!==pg);SET.prefPage=pg}
function prFill(){
  for(const r of $$('[name=prUi]'))r.checked=r.value===SET.ui;$('#prHints').checked=!!SET.hints;
  for(const r of $$('[name=prPress]'))r.checked=r.value===(SET.pressCol||'amber');
  $('#prPat').value=SET.expPat||'{project}_{scene}';prPatEx();
  const d=npDef();$('#pnRes').value=d.res;$('#pnFps').value=d.fps;$('#pnFrame').checked=!!d.pframe;$('#pnPen').value=d.penColor;
  $('#pnOnion').value=d.onion;$('#pnOnN').value=d.onionN;$('#pnOnNx').value=d.onionNextN;$('#pnCw').value=d.cw;$('#pnShort').value=d.shortN;$('#pnTog').value=d.toggleHz;
  $('#pnSnd').value=d.shutterSnd;$('#pnDelay').value=d.delay;$('#pnAvg').value=String(d.avg);prOuts()}
function prOuts(){$('#pnOnionO').textContent=$('#pnOnion').value+'%';$('#pnCwO').textContent=$('#pnCw').value+' px';$('#pnTogO').textContent=$('#pnTog').value+'/s'}
function prPatEx(){$('#prPatEx').textContent='Example: '+(SC?expBase():'Fox_walk_Scene_01')+'_v01.mp4'}
function openPrefs(pg){prFill();if(window.prefsOpen)prefsOpen();$('#prSearch').value='';prSearch();prPage(pg||SET.prefPage||'look');$('#dPrefs').showModal()}
/* the shortcut list moves here from its old window */
{const h=$('#help');const c=h.querySelector('.cols');if(c)$('#prKeys').append(c);
  $('#prKeyQ').addEventListener('input',e=>{const q=e.target.value.trim().toLowerCase();$$('#prKeys tr').forEach(tr=>tr.hidden=!!q&&!tr.textContent.toLowerCase().includes(q))})}
$('#prNav').addEventListener('click',e=>{const b=e.target.closest('[data-pg]');if(!b)return;$('#prSearch').value='';prSearch();prPage(b.dataset.pg)});
/* search: shows the options whose words match, from every page */
function prSearch(){const q=$('#prSearch').value.trim().toLowerCase(),secs=$$('#dPrefs section[data-pg]');$('#dPrefs').classList.toggle('srch',!!q);
  if(!q){secs.forEach(s=>s.querySelectorAll('.prow,.popt,h4,p,tr').forEach(x=>x.classList.remove('nomatch')));prPage(SET.prefPage||'look');$('#prNone').hidden=true;return}
  let any=false;for(const s of secs){let hit=false;
    /* a heading that matches shows the options under it */
    s.querySelectorAll('p').forEach(x=>x.classList.add('nomatch'));let hd=false;
    s.querySelectorAll('h4,.prow,.popt,tr').forEach(x=>{const own=x.textContent.toLowerCase().includes(q)||[...x.querySelectorAll('input[aria-label]')].some(i=>i.getAttribute('aria-label').toLowerCase().includes(q));
      if(x.tagName==='H4'){hd=own;x.classList.toggle('nomatch',!own);return}const m=own||hd;x.classList.toggle('nomatch',!m);if(m&&!x.closest('#prFiles[hidden]'))hit=true});
    s.hidden=!hit;if(hit)any=true}
  $$('#prNav [data-pg]').forEach(b=>b.classList.remove('on'));$('#prNone').hidden=any}
$('#prSearch').addEventListener('input',prSearch);
$$('[name=prUi]').forEach(r=>r.addEventListener('change',()=>{SET.ui=r.value;saveSet();syncUI();lastDrawRect='';setTimeout(drawRuler,30)}));
$('#prHints').addEventListener('change',e=>setOpt('hints',e.target.checked));
$$('[name=prPress]').forEach(r=>r.addEventListener('change',()=>{SET.pressCol=r.value;saveSet();syncUI()}));
$('#prPat').addEventListener('input',e=>{SET.expPat=e.target.value.trim()||'';saveSet();prPatEx()});
/* New project: start values, saved as soon as they change */
{const map={pnRes:['res',v=>v],pnFps:['fps',v=>clamp(Math.round(+v)||12,1,60)],pnFrame:['pframe',(v,el)=>el.checked],pnPen:['penColor',v=>v],pnOnion:['onion',v=>+v],pnOnN:['onionN',v=>clamp(+v||1,1,6)],
  pnOnNx:['onionNextN',v=>clamp(+v||0,0,6)],pnCw:['cw',v=>+v],pnShort:['shortN',v=>clamp(+v||12,2,200)],pnTog:['toggleHz',v=>+v],pnSnd:['shutterSnd',v=>v],pnDelay:['delay',v=>clamp(+v||0,0,30)],pnAvg:['avg',v=>+v]};
  for(const id in map){const [k,f]=map[id],el=$('#'+id);el.addEventListener(el.type==='range'?'input':'change',()=>{SET.npDef={...(SET.npDef||{}),[k]:f(el.value,el)};saveSet();prOuts()})}}
$('#pnFromPr').addEventListener('click',()=>{if(!PR)return toast('Open a project first');const v={res:PR.res,fps:PR.fps};for(const k of NPKEYS)if(k in PVIEW)v[k]=SET[k];SET.npDef=v;saveSet();prFill();toast('New projects will start like “'+PR.name+'”')});
$('#prReset').addEventListener('click',async()=>{if(!await ask('Reset to defaults?',[{type:'note',text:'Buttons, descriptions, pressed buttons, export file names and the start values of new projects go back to how they were at first. Folders stay as they are. Open projects keep their own settings.'}],'Reset'))return;
  SET.ui='both';SET.hints=false;SET.pressCol='amber';SET.expPat='';SET.npDef=null;saveSet();syncUI();prFill()});
pmenu.addEventListener('click',e=>{const b=e.target.closest('[data-pm]');if(!b)return;const a=b.dataset.pm;
  closeMenus();
  if(a.startsWith('ui-')){SET.ui=a.slice(3);saveSet();syncUI();lastDrawRect='';setTimeout(drawRuler,30);return}
  if(a==='hints'){setOpt('hints',!SET.hints);return}
  ({new:()=>showSplash(),open:()=>$('#fProj').click(),import:()=>{if(SC)$('#fImg').click()},save:exportProject,settings:openProjSettings,timeline:()=>{syncUI();$('#dTl').showModal()},
    phone:()=>$('#dPhone').showModal(),prefs:openPrefs,keys:()=>openPrefs('keys'),help:()=>$('#dHelpDoc').showModal(),about:()=>$('#dAbout').showModal()})[a]();
});

/* ---------- projects ---------- */
let projects=[],PR=null,projSaveT=null,npDir=null;
const projScenes=()=>scenes.filter(s=>PR&&s.projectId===PR.id).sort((a,b)=>a.created-b.created);
function saveProj(){if(!PR)return;clearTimeout(projSaveT);const p=PR;projSaveT=setTimeout(()=>{projSaveT=null;DB.put('projects',p).catch(e=>toast('Could not save project settings: '+e.message))},300)}
const newProjObj=(name,res,fps,dir)=>({id:uid(),name,res,cam:'auto',fps,dir:dir||null,created:Date.now(),opened:Date.now(),lastScene:null,view:npView()});
function updProjUI(){const el=$('#projName');el.textContent=PR?PR.name:'';el.title=PR?`${PR.name} · ${PR.res.replace('x','×')} · ${PR.fps} fps${PR.dir?' · folder: '+PR.dir.name:''}`:'';document.title=PR?`${PR.name} — Cranimator`:'Cranimator';updDir()}
async function openProject(p){
  if(SC)await flushSave();stopPlay();
  const vch=applyView(p);PR=p;p.opened=Date.now();await DB.put('projects',p);
  {const cr=p.cam||p.res;SET.camAuto=cr==='auto';const v=SET.camAuto?autoRes():cr;if(v&&SET.res!==v){SET.res=v;saveSet();syncUI();if(stream)startCam()}else saveSet()}lastDrawRect='';updResLists();
  SC=null;const list=projScenes();list.forEach(sceneNum);
  if(!list.length)await newScene('Scene 01');else await openScene(list.find(s=>s.id===p.lastScene)||list[list.length-1]);
  saveSet();syncUI();vch.forEach(k=>{try{onSet(k)}catch(e){}});try{updOrient()}catch(e){}
  updProjUI();hideSplash();
}
const fmtAgo=t=>{const m=(Date.now()-t)/60000;if(m<1)return'just now';if(m<60)return Math.round(m)+' min ago';const h=m/60;if(h<24)return Math.round(h)+' h ago';const d=h/24;if(d<30)return Math.round(d)+' days ago';return new Date(t).toLocaleDateString()};
function uniqName(base){let n=base,i=2;while(projects.some(p=>p.name===n))n=`${base} ${i++}`;return n}
function showSplash(){
  $('#spClose').hidden=!PR&&!projects.length;
  $('#npName').value=uniqName('Project '+(projects.length+1));{const d=npDef();$('#npRes').value=d.res;$('#npFps').value=d.fps}npDir=null;updNpDir();
  ($('#npNote')||{}).textContent=window.showDirectoryPicker?'With a folder, every shot is also saved there as a PNG, and Save project writes the project file there. Without one, the project lives in this browser.':'Folders on disk need Chrome or Edge. The project will be kept in this browser — use Save project to keep a copy.';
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
    const im=document.createElement('span');im.className='rpth';const tx=document.createElement('span');tx.className='rptx';tx.append(t,m);
    b.append(im,tx);b.addEventListener('click',()=>openProject(p));
    const del=document.createElement('button');del.className='rpdel io';del.title=p.path||p.dir?'Remove from the list (the folder stays on disk)':'Delete project';del.setAttribute('aria-label',del.title);
    del.innerHTML='<svg class="i" aria-hidden="true"><use href="#i-del"/></svg>';del.addEventListener('click',()=>forgetProject(p));
    const row=document.createElement('div');row.className='rpw';row.append(b,del);box.append(row);recentThumb(p,ss,im)}
}
/* a small picture of each project: the last frame of the scene it was left on */
const RTH=new Map();
async function recentThumb(p,ss,el){try{const sc=ss.find(s=>s.id===p.lastScene&&s.frames.length)||ss.find(s=>s.frames.length);if(!sc){el.classList.add('none');return}
  const id=sc.frames[sc.frames.length-1].id;let u=RTH.get(id);
  if(!u){const r=await DB.get('blobs',id);const bl=r&&(r.thumb||r.prev);if(!bl){el.classList.add('none');return}u=URL.createObjectURL(bl);RTH.set(id,u)}
  el.style.backgroundImage=`url(${u})`}catch(e){el.classList.add('none')}}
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
function updPsDir(){const el=$('#psDir');el.value=PR.dir?PR.dir.name:'Browser storage only';el.readOnly=true;el.title=el.value;$('#psOpen').hidden=true;$('#psDirOff').hidden=!PR.dir;$('#psDirBtn').disabled=!window.showDirectoryPicker}
$('#psName').addEventListener('change',()=>{const v=$('#psName').value.trim();if(v){PR.name=v;saveProj();updProjUI()}});
$('#psRes').addEventListener('change',()=>{if(!PR)return;PR.res=$('#psRes').value;saveProj();updProjUI();lastDrawRect='';updResLists()});
$('#psFps').addEventListener('change',()=>{PR.fps=clamp(Math.round(+$('#psFps').value)||12,1,60);$('#psFps').value=PR.fps;saveProj();updProjUI()});
$('#psDirBtn').addEventListener('click',async()=>{try{PR.dir=await showDirectoryPicker({mode:'readwrite',id:'sf-project'});saveProj();updPsDir();updProjUI();toast('Shots will also be saved to “'+PR.dir.name+'”')}catch(e){if(e.name!=='AbortError')toast(e.message)}});
$('#psDirOff').addEventListener('click',()=>{PR.dir=null;saveProj();updPsDir();updProjUI()});
$('#psDel').addEventListener('click',deleteProject);
async function deleteProject(){
  const list=projScenes(),fr=list.reduce((a,s)=>a+s.frames.length,0);
  const o=await ask(`Delete project “${PR.name}”?`,[{type:'note',text:`All ${list.length} scene${list.length===1?'':'s'} and ${fr} frames stored in this browser will be deleted. This cannot be undone.${PR.dir?' Files already written to the project folder on disk stay there.':''}`}],'Delete project');
  if(!o)return;$('#dProj').close();setBusy('Deleting project…',.3);
  try{const name=PR.name;await dropProject(PR);hideBusy();showSplash();toast(`Project “${name}” deleted`);
  }catch(e){hideBusy();console.error(e);toast('Could not delete: '+e.message)}
}
/* everything of one project out of the browser’s storage; a project folder on disk is not touched */
async function dropProject(p){const cur=PR&&PR.id===p.id,list=scenes.filter(s=>s.projectId===p.id);
  if(cur){stopPlay();clearRefs()}
  for(const s of list){await delAllRefs(s);for(const k of ['audio:','draw:'])await DB.del('blobs',k+s.id);await DB.del('scenes',s.id)}
  await DB.del('projects',p.id);scenes=scenes.filter(s=>s.projectId!==p.id);projects=projects.filter(x=>x.id!==p.id);
  for(const s of list)for(const f of s.frames){const u=RTH.get(f.id);if(u){URL.revokeObjectURL(u);RTH.delete(f.id)}}
  if(cur){PR=null;SC=null;tl.innerHTML='';updProjUI()}
  try{await gc()}catch(e){console.error(e)}}
/* the trash button on a row of Recent projects */
async function forgetProject(p){const ss=scenes.filter(s=>s.projectId===p.id),fr=ss.reduce((a,s)=>a+s.frames.length,0),onDisk=!!(p.path||p.dir);
  const o=await ask(onDisk?`Remove “${p.name}” from the list?`:`Delete project “${p.name}”?`,[{type:'note',text:onDisk
    ?'The project folder stays on disk with all its shots; open it again any time with Open project.'
    :`It is kept only in this browser: its ${ss.length} scene${ss.length===1?'':'s'} and ${fr} frame${fr===1?'':'s'} will be deleted. This cannot be undone. To keep a copy, open it and use Save project first.`}],onDisk?'Remove from list':'Delete project');
  if(!o)return;setBusy('Removing…',.3);
  try{const name=p.name;await dropProject(p);hideBusy();renderRecent();toast(onDisk?`“${name}” removed from the list`:`Project “${name}” deleted`)}
  catch(e){hideBusy();console.error(e);toast('Could not remove: '+e.message)}}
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

