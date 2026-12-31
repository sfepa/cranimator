/* ---------- desktop app (Electron): every project lives in its own folder ----------
   <Folder>/<Name>.cranim            the project file (scenes, timeline, settings), rewritten as you work
   <Folder>/sc01_cap/<Name>_sc01_cap_0001.png …   every shot, as it is taken
   <Folder>/sc01_import/…            frames brought in with Import frames
   <Folder>/sc01_media/…             sound, drawing layer, reference images and video
   The app keeps only small previews of the frames in its own data folder, to play them back fast. */
const DK={quiet:0,timers:new Map(),info:null,npParent:null};
/* folder and project-file names keep the name as typed; only characters Windows forbids are left out */
const dirName=n=>String(n||'Untitled').replace(/[\\/:*?"<>|\x00-\x1f]/g,'').replace(/[. ]+$/,'').trim()||'Untitled';
window.__crFlush=async()=>{try{await flushSave();if(projSaveT){clearTimeout(projSaveT);projSaveT=null;if(PR)await DB.put('projects',PR)}if(window.crDesktop)await DK.flush()}catch(e){}};
if(window.crDesktop){
  const D=crDesktop,join=(...a)=>a.filter(Boolean).join('/').replace(/\\/g,'/').replace(/\/+/g,'/');
  document.body.classList.add('desktop');
  D.info().then(i=>{DK.info=i}).catch(()=>{});
  const projOf=sc=>sc?projects.find(p=>p.id===sc.projectId):null;
  const extOf=n=>{const m=/\.[a-z0-9]{1,5}$/i.exec(n||'');return m?m[0].toLowerCase():'.bin'};
  const write=(base,rel,data)=>D.fs('write',base,rel,data);

  /* ---- the project file ---- */
  DK.manifest=async p=>{if(!p||!p.path)return;
    const list=scenes.filter(s=>s.projectId===p.id).sort((a,b)=>a.created-b.created),saved=Date.now();
    const data={app:'Cranimator',format:'folder',version:4,appVersion:VERSION,saved,project:{id:p.id,name:p.name,res:p.res,fps:p.fps,created:p.created,lastScene:p.lastScene},scenes:list};
    const name=dirName(p.name)+'.cranim';await write(p.path,name,JSON.stringify(data));
    if(p.file&&p.file!==name)await D.fs('remove',p.path,p.file);
    p.file=name;p.saved=saved;DK.quiet++;try{await DB.put('projects',p)}finally{DK.quiet--}};
  DK.later=p=>{clearTimeout(DK.timers.get(p.id));DK.timers.set(p.id,setTimeout(()=>{DK.timers.delete(p.id);DK.manifest(p).catch(e=>toast('Could not write the project file: '+e.message,6000))},600))};
  DK.flush=async()=>{const ids=[...DK.timers.keys()];for(const id of ids){clearTimeout(DK.timers.get(id));DK.timers.delete(id);await DK.manifest(projects.find(p=>p.id===id))}};

  /* ---- sound, drawing and references go to <scene>_media as they change ---- */
  async function mediaOut(k,v,p,base){const [kind,sid,lid,i]=k.split(':'),s=scenes.find(x=>x.id===sid);p=p||projOf(s);base=base||(p&&p.path);if(!s||!base||!v)return;
    const dir=scTag(s)+'_media';
    if(kind==='audio'&&v.blob){s.audioName=v.name||'audio';for(const f of (await D.fs('list',base,dir))||[])if(/^audio\./.test(f.name))await D.fs('remove',base,join(dir,f.name));await write(base,join(dir,'audio'+extOf(v.name)),await v.blob.arrayBuffer())}
    else if(kind==='draw'&&v.blob)await write(base,join(dir,'drawing.png'),await v.blob.arrayBuffer());
    else if(kind==='rv'&&v.blob){const l=(s.refs||[]).find(x=>x.id===lid);await write(base,join(dir,`ref_${lid}${extOf((l&&l.name)||v.name)}`),await v.blob.arrayBuffer())}
    else if(kind==='rs'&&v.prev)await write(base,join(dir,`ref_${lid}`,String(+i+1).padStart(4,'0')+'.jpg'),await v.prev.arrayBuffer());
    else return;if(p&&p.path===base)DK.later(p)}
  async function mediaIn(s,base){const dir=scTag(s)+'_media',L=(await D.fs('list',base,dir))||[];
    for(const f of L){const rd=async n=>{const b=await D.fs('read',base,join(dir,n));return b?new Blob([b]):null};
      if(!f.dir&&/^audio\./.test(f.name)){const b=await rd(f.name);if(b)await DB.put('blobs',{blob:b,name:s.audioName||f.name},'audio:'+s.id)}
      else if(!f.dir&&f.name==='drawing.png'){const b=await rd(f.name);if(b)await DB.put('blobs',{blob:new Blob([b],{type:'image/png'})},'draw:'+s.id)}
      else if(!f.dir&&/^ref_/.test(f.name)){const b=await rd(f.name);if(b)await DB.put('blobs',{blob:b},`rv:${s.id}:${f.name.slice(4).replace(/\.[^.]*$/,'')}`)}
      else if(f.dir&&/^ref_/.test(f.name)){const lid=f.name.slice(4),J=((await D.fs('list',base,join(dir,f.name)))||[]).filter(x=>/\.jpe?g$/i.test(x.name)).map(x=>x.name).sort();
        for(let i=0;i<J.length;i++){const b=await D.fs('read',base,join(dir,f.name,J[i]));if(b)await DB.put('blobs',{prev:new Blob([b],{type:'image/jpeg'})},`rs:${s.id}:${lid}:${i}`)}}}}

  /* ---- every change of a project or scene rewrites the project file; media keys write their files ---- */
  const put0=DB.put.bind(DB);
  DB.put=async function(st,v,k){const r=await put0(st,v,k);if(!DK.quiet){try{
    if(st==='scenes'){const p=projOf(v);if(p&&p.path)DK.later(p)}
    else if(st==='projects'){if(v&&v.path)DK.later(v)}
    else if(st==='blobs'&&typeof k==='string'&&/^(audio|draw|rv|rs):/.test(k))await mediaOut(k,v)}catch(e){toast('Project folder: '+e.message,5000)}}return r};

  /* ---- frames: written as files when shot or imported, read back from the folder when needed in full ---- */
  frameStoreHook=async(id,png,kind)=>{if(!PR||!PR.path||!SC)return false;
    const n=kind==='import'?(SC.impCount=(SC.impCount||0)+1):(SC.capCount||0)+1,sp=shotPath(kind,n),rel=join(sp.dir,sp.name);
    try{await write(PR.path,rel,await png.arrayBuffer());(SC.ff||(SC.ff={}))[id]=rel;return true}catch(e){toast('Could not write the shot to the project folder: '+e.message,6000);return false}};
  frameReplaceHook=async(id,png,sc)=>{const p=projOf(sc),rel=sc&&sc.ff&&sc.ff[id];if(!p||!p.path||!rel)return false;
    try{await write(p.path,rel,await png.arrayBuffer());return true}catch(e){toast('Could not write the photo to the project folder: '+e.message,6000);return false}};
  frameFileHook=async(id,sc)=>{const tries=[];const p=projOf(sc);if(p&&p.path&&sc.ff&&sc.ff[id])tries.push([p.path,sc.ff[id]]);
    for(const s of scenes){const q=projOf(s);if(s!==sc&&s.ff&&s.ff[id]&&q&&q.path)tries.push([q.path,s.ff[id]])}
    for(const [b,r] of tries){const a=await D.fs('read',b,r);if(a)return new Blob([a],{type:'image/png'})}return null};

  async function mediaAll(s,p,base){for(const key of ['audio:','draw:']){const v=await DB.get('blobs',key+s.id);if(v)await mediaOut(key+s.id,v,p,base)}
    for(const l of s.refs||[]){if(l.kind==='video'){const v=await DB.get('blobs',`rv:${s.id}:${l.id}`);if(v)await mediaOut(`rv:${s.id}:${l.id}`,v,p,base)}
      else for(let i=0;i<(l.count||0);i++){const v=await DB.get('blobs',`rs:${s.id}:${l.id}:${i}`);if(v)await mediaOut(`rs:${s.id}:${l.id}:${i}`,v,p,base)}}}
  /* a duplicated scene copies its sound and references inside the app before it exists: write them to the folder afterwards */
  {const d0=dupScene;dupScene=async function(){await d0();if(SC&&PR&&PR.path){await mediaAll(SC,PR,PR.path);DK.later(PR)}}}
  /* ---- write a whole project into a folder (a project kept only in the app, an opened archive, or Save as) ---- */
  DK.writeTo=async(p,base)=>{
    const list=scenes.filter(s=>s.projectId===p.id).sort((a,b)=>a.created-b.created);list.forEach(sceneNum);
    const done=new Map(),total=list.reduce((a,s)=>a+s.frames.length,0);let k=0;const plan=[];
    for(const s of list){const ff={};let cap=0,imp=0;
      for(const f of s.frames){setBusy(`Writing frames to the project folder ${++k} of ${total}`,k/Math.max(1,total));
        if(done.has(f.id)){ff[f.id]=done.get(f.id);continue}
        const r=await frameRec(f.id,s);if(!r||!r.png)continue;const isImp=/_import\//.test((s.ff&&s.ff[f.id])||''),sp=shotPath(isImp?'import':'cap',isImp?++imp:++cap,s,p),rel=join(sp.dir,sp.name);
        await write(base,rel,await r.png.arrayBuffer());ff[f.id]=rel;done.set(f.id,rel)}
      plan.push([s,ff,cap,imp])}
    for(const [s] of plan)await mediaAll(s,p,base);
    for(const [s,ff,cap,imp] of plan){s.ff=ff;s.capCount=cap;s.impCount=imp}
    p.path=base;p.dir=null;DK.quiet++;try{for(const [s] of plan)await DB.put('scenes',s)}finally{DK.quiet--}
    /* the full frames now live in the folder: keep only previews in the app */
    DK.quiet++;try{for(const id of done.keys()){const r=await DB.get('blobs',id);if(r&&r.png){delete r.png;await DB.put('blobs',r,id)}}}finally{DK.quiet--}
    await DK.manifest(p);hideBusy()};

  /* ---- open a project folder from its .cranim file (from this or another computer) ---- */
  const samePath=(a,b)=>a&&b&&a.replace(/\\/g,'/').replace(/\/$/,'').toLowerCase()===b.replace(/\\/g,'/').replace(/\/$/,'').toLowerCase();
  DK.openFolder=async(dir,data,file)=>{
    let p=projects.find(x=>samePath(x.path,dir));
    if(p&&(p.saved||0)>=(data.saved||0)){p.file=file||p.file;return op0(p)}
    const pd=data.project||{};
    if(!p){const clash=projects.some(x=>x.id===pd.id);p={...newProjObj(pd.name||'Project',pd.res||SET.res,pd.fps||12,null),...(clash?{}:{id:pd.id}),created:pd.created||Date.now()}}
    else{for(const s of scenes.filter(s=>s.projectId===p.id))await DB.del('scenes',s.id);scenes=scenes.filter(s=>s.projectId!==p.id);Object.assign(p,{name:pd.name||p.name,res:pd.res||p.res,fps:pd.fps||p.fps})}
    p.path=dir;p.file=file;p.saved=data.saved||Date.now();p.dir=null;
    const list=(data.scenes||[]).map(s=>({...s,projectId:p.id,id:scenes.some(x=>x.id===s.id)?uid():s.id}));
    if(pd.lastScene){const i=(data.scenes||[]).findIndex(s=>s.id===pd.lastScene);p.lastScene=i>=0?list[i].id:null}
    const need=[];for(const s of list)for(const f of s.frames)if(!need.some(x=>x[0]===f.id))need.push([f.id,s]);
    DK.quiet++;
    try{for(let k=0;k<need.length;k++){const [id,s]=need[k];if(await DB.get('blobs',id))continue;setBusy(`Reading frames ${k+1} of ${need.length}`,k/need.length);
        const rel=s.ff&&s.ff[id];if(!rel)continue;const a=await D.fs('read',dir,rel);if(!a)continue;const pb=new Blob([a],{type:'image/png'}),bmp=await createImageBitmap(pb);
        const d=await derivs(bmp,bmp.width,bmp.height);await DB.put('blobs',{...d,w:bmp.width,h:bmp.height},id);bmp.close()}
      for(let i=0;i<list.length;i++){setBusy(`Reading scene ${i+1} of ${list.length}`,i/list.length);await mediaIn(list[i],dir);await DB.put('scenes',list[i]);scenes.push(list[i])}
      if(!projects.includes(p))projects.push(p);await DB.put('projects',p)}
    catch(e){toast('Could not read the project: '+e.message,6000)}finally{DK.quiet--;hideBusy()}
    return op0(p)};

  /* ---- opening a project: it must have a folder; a newer project file (changed elsewhere) is read again ---- */
  const op0=openProject;
  openProject=async function(p){
    if(!p.path){const o=await ask(`Choose a folder for “${p.name}”`,[{type:'note',text:'This project is kept only inside the app. Choose a folder: every shot and the project file will be written there, and from then on it is saved there as you work.'}],'Choose folder…');
      if(o){const dir=await newProjectDir(p.name);if(dir){try{await DK.writeTo(p,dir);toast('Project saved to '+dir,6000)}catch(e){hideBusy();toast('Could not write the project: '+e.message,6000)}}}
      return op0(p)}
    if(!await D.fs('exists',p.path,'')){toast(`The project folder is not there any more: ${p.path}. If it was moved, open it with Open project…`,9000);return}
    try{const f=p.file||dirName(p.name)+'.cranim',a=await D.fs('read',p.path,f);if(a){const data=JSON.parse(new TextDecoder().decode(a));if((data.saved||0)>(p.saved||0)+1000)return DK.openFolder(p.path,data,f)}}catch(e){}
    return op0(p)};

  /* ---- where new projects go: <folder>/<Name>. The folder is set in Preferences (or with “Use for new projects” when
     creating one); by default Documents/Cranimator. A path can be typed, or chosen with the folder button. ---- */
  async function freeDir(parent,name){let d=join(parent,dirName(name)),i=2;while(await D.fs('exists',d,''))d=join(parent,`${dirName(name)} ${i++}`);return d}
  const docsRoot=()=>join((DK.info&&DK.info.docs)||'','Cranimator');
  const projRoot=()=>SET.projRoot||docsRoot();
  const defParent=()=>DK.npParent||projRoot();
  const absPath=v=>{v=(v||'').trim().replace(/\\/g,'/').replace(/\/+$/,'');return /^([a-z]:\/|\/)/i.test(v)?v:null};
  async function newProjectDir(name){const par=await D.pickFolder('Where should the project folder go?',defParent());if(!par)return null;DK.npParent=par;const d=await freeDir(par,name);await D.fs('mkdir',d,'');return d}
  /* New project: Location is an address with a folder button, and a box to keep it for the next projects */
  {const f=$('#npDir').closest('.fld');f.classList.add('pth');f.innerHTML='<span>Location</span><span class="pathrow"><input type="text" id="npPath" spellcheck="false" autocomplete="off"><button type="button" id="npPick" class="ib" title="Choose a folder"><svg class="i" aria-hidden="true"><use href="#i-folder"/></svg></button></span>';
    const r=$('#npDirBtn').closest('.row');r.innerHTML='<label class="ck"><input type="checkbox" id="npKeep"> Use for new projects from now on</label><button id="npDirBtn" hidden></button><button id="npDirOff" hidden></button>';r.after(Object.assign(document.createElement('p'),{id:'npDir',className:'hint nppath'}));r.classList.add('npkeep')}
  updNpDir=function(){const el=$('#npPath');if(document.activeElement!==el)el.value=defParent();$('#npDir').textContent='→ '+join(absPath(el.value)||defParent(),dirName($('#npName').value.trim()||'Untitled'));$('#npKeep').checked=!!SET.projRoot&&defParent()===SET.projRoot};
  $('#npName').addEventListener('input',()=>updNpDir());
  $('#npPath').addEventListener('input',()=>{const v=absPath($('#npPath').value);if(v)DK.npParent=v;updNpDir()});
  $('#npPath').addEventListener('change',()=>{const v=absPath($('#npPath').value);if(!v){toast('Type a full folder path, for example D:/Animation',5000);$('#npPath').value=defParent()}updNpDir()});
  $('#npPick').addEventListener('click',async()=>{const par=await D.pickFolder('Where should the project folder go?',defParent());if(par){DK.npParent=par.replace(/\\/g,'/');$('#npPath').value=DK.npParent;updNpDir()}});
  $('#npKeep').addEventListener('change',e=>{if(e.target.checked){SET.projRoot=defParent();saveSet();toast('New projects will go to '+SET.projRoot,4000)}else{SET.projRoot='';saveSet()}updNpDir()});
  {const s0=showSplash;showSplash=function(){s0();DK.npParent=null;updNpDir();const h=$('.sprec .hint');if(h)setDesc(h,'Open a project with the .cranim file in its folder. A .cranim archive saved by the browser version opens too: it is unpacked into a folder you choose.')}}
  createProject=async function(){
    const name=$('#npName').value.trim()||'Untitled',fps=clamp(Math.round(+$('#npFps').value)||12,1,60),res=$('#npRes').value;
    const par=absPath($('#npPath').value)||defParent();if($('#npKeep').checked&&SET.projRoot!==par){SET.projRoot=par;saveSet()}
    let dir;try{await D.fs('mkdir',par,'');dir=await freeDir(par,name);await D.fs('mkdir',dir,'')}catch(e){return toast('Could not make the project folder: '+e.message,6000)}
    const p=newProjObj(name,res,fps,null);p.path=dir;projects.push(p);await DB.put('projects',p);await openProject(p);toast(`Project “${name}” created in ${dir}`,5000)};
  $('#npCreate').addEventListener('click',e=>{e.stopImmediatePropagation();createProject()},true);

  /* ---- Preferences → Folders: where new projects and exports go ---- */
  window.prefsOpen=()=>{$('#prFiles').hidden=false;$('#prProj').value=projRoot();const m=SET.expMode||'sub';$$('[name=prExpM]').forEach(r=>r.checked=r.value===m);$('#prExpDir').value=SET.expDir||'';$('#prExpRow').hidden=m!=='custom'};
  const setPath=(inp,key,fallback)=>{const v=absPath(inp.value);if(v){SET[key]=v;saveSet()}else{toast('Type a full folder path, for example D:/Animation',5000);inp.value=SET[key]||fallback()}};
  $('#prProj').addEventListener('change',e=>setPath(e.target,'projRoot',docsRoot));
  $('#prProjB').addEventListener('click',async()=>{const v=await D.pickFolder('Folder for new projects',projRoot());if(v){SET.projRoot=v.replace(/\\/g,'/');saveSet();$('#prProj').value=SET.projRoot}});
  $$('[name=prExpM]').forEach(r=>r.addEventListener('change',()=>{SET.expMode=r.value;saveSet();$('#prExpRow').hidden=SET.expMode!=='custom';if(SET.expMode==='custom'&&!SET.expDir)$('#prExpB').click()}));
  $('#prDataB').addEventListener('click',()=>D.openDataFolder());
  $('#prExpDir').addEventListener('change',e=>setPath(e.target,'expDir',()=>''));
  $('#prExpB').addEventListener('click',async()=>{const v=await D.pickFolder('Folder for exports',SET.expDir||projRoot());if(v){SET.expDir=v.replace(/\\/g,'/');saveSet();$('#prExpDir').value=SET.expDir}});

  /* ---- Export: straight into a folder, no question afterwards. The project remembers a folder picked in the Export window. ---- */
  window.expDest={
    get(){if(PR&&PR.expTo)return PR.expTo;const m=SET.expMode||'sub';
      if(m==='custom'&&SET.expDir)return SET.expDir;if(!PR||!PR.path)return SET.expDir||join(projRoot(),'Export');return m==='proj'?PR.path:join(PR.path,'Export')},
    pick:async cur=>{const v=await D.pickFolder('Where should the export go?',absPath(cur)||window.expDest.get());return v?v.replace(/\\/g,'/'):null},
    async check(to){const d=absPath(to);if(!d){toast('Type a full folder path, for example D:/Animation/Export',6000);return null}
      if(PR&&d!==PR.expTo){const def=(()=>{const t=PR.expTo;PR.expTo=null;const g=window.expDest.get();PR.expTo=t;return g})();PR.expTo=d===def?null:d;saveProj()}
      try{await D.fs('mkdir',d,'')}catch(e){toast('Could not use the folder: '+e.message,6000);return null}return d},
    exists:(dir,name)=>D.fs('exists',dir,name),
    write:async(dir,name,blob)=>write(dir,name,await blob.arrayBuffer()),
    done(dir,msg){toastAct(msg+' — '+dir,'Show in folder',()=>D.openPath(dir),9000)}};

  /* ---- Open project…: a project file in its folder, or a .cranim archive from the browser version ---- */
  async function openFile(){const f=await D.pickProject(PR&&PR.path?PR.path:defParent());if(!f)return;
    const a=await D.readFile(f);if(!a)return toast('Could not read '+f,6000);const u=new Uint8Array(a);
    if(u[0]===0x7b){try{const data=JSON.parse(new TextDecoder().decode(u));if(data.format!=='folder')throw new Error('unknown project file');
        const cut=f.replace(/\\/g,'/').lastIndexOf('/');return DK.openFolder(f.slice(0,cut),data,f.slice(cut+1))}catch(e){return toast('Could not open: '+e.message,6000)}}
    return importZip(new File([a],f.replace(/\\/g,'/').split('/').pop()))}
  $('#spOpen').addEventListener('click',e=>{e.stopImmediatePropagation();openFile()},true);
  $('#projMenu').addEventListener('click',e=>{const b=e.target.closest('[data-pm]');if(!b)return;const a=b.dataset.pm;
    if(a==='open'){e.stopImmediatePropagation();closeMenus();openFile()}
    else if(a==='pfolder'){e.stopImmediatePropagation();closeMenus();if(PR&&PR.path)D.openPath(PR.path);else toast('This project has no folder yet')}},true);
  $('[data-pm=settings]').insertAdjacentHTML('afterend','<button data-pm="pfolder">Open project folder</button>');

  /* ---- Save / Save as ---- */
  exportProject=async function(){await window.__crFlush();if(PR&&PR.path)toast('Saved — everything is in '+PR.path,4000)};
  saveProjectAs=async function(){if(!PR)return;
    const o=await ask('Save project as',[{name:'name',label:'Name of the copy',value:uniqName(PR.name+' copy')},{type:'note',text:'The whole project is copied into a new folder, with all its shots. You continue working in the copy; the original stays as it was.'}],'Choose where…');
    if(!o)return;const name=(o.name||'').trim();if(!name)return toast('Enter a name');if(projects.some(p=>p.name===name))return toast(`A project called “${name}” already exists`);
    const par=await D.pickFolder('Where should the copy go?',PR.path?PR.path.replace(/\/[^/]*$/,''):defParent());if(!par)return;
    await window.__crFlush();const src=projScenes(),np={...newProjObj(name,PR.res,PR.fps,null),lastScene:null};
    try{for(const a of src){const s=JSON.parse(JSON.stringify(a));s.id=uid();s.projectId=np.id;s.created=a.created;if(PR.lastScene===a.id)np.lastScene=s.id;
        DK.quiet++;try{for(const k of ['audio:','draw:']){const r=await DB.get('blobs',k+a.id);if(r)await DB.put('blobs',r,k+s.id)}
          for(const l of s.refs||[]){if(l.kind==='seq')for(let j=0;j<(l.count||0);j++){const r=await DB.get('blobs',`rs:${a.id}:${l.id}:${j}`);if(r)await DB.put('blobs',r,`rs:${s.id}:${l.id}:${j}`)}else{const r=await DB.get('blobs',`rv:${a.id}:${l.id}`);if(r)await DB.put('blobs',r,`rv:${s.id}:${l.id}`)}}
          scenes.push(s);await DB.put('scenes',s)}finally{DK.quiet--}}
      projects.push(np);DK.quiet++;try{await DB.put('projects',np)}finally{DK.quiet--}
      const dir=await freeDir(par,name);await DK.writeTo(np,dir);await op0(np);toast('Copy saved to '+dir,6000)}
    catch(e){hideBusy();toast('Could not copy the project: '+e.message,6000)}};

  /* ---- Project settings: the folder is shown and opened, not changed ---- */
  /* the folder is shown in an address line, as in a file manager: select or copy it, or type another folder and press Enter to open it */
  {const u=updPsDir;updPsDir=function(){u();const el=$('#psDir');el.value=PR.path||'';el.placeholder='(no folder yet)';el.readOnly=false;el.title=PR.path||'';
    $('#psOpen').hidden=false;$('#psOpen').disabled=!PR.path;$('#psDirRow').hidden=true}}
  $('#psOpen').addEventListener('click',()=>{const v=$('#psDir').value.trim()||(PR&&PR.path);if(v)D.openPath(v)});
  $('#psDir').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#psOpen').click()}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();updPsDir()}});
  {const u=updProjUI;updProjUI=function(){u();const el=$('#projName');if(PR&&PR.path)el.title=`${PR.name} · ${PR.res.replace('x','×')} · ${PR.fps} fps · ${PR.path}`}}
  /* removing a project from the list never touches its folder */
  async function forget(p){const own=scenes.filter(s=>s.projectId===p.id);
    for(const s of own){await delAllRefs(s);for(const k of ['audio:','draw:'])await DB.del('blobs',k+s.id);await DB.del('scenes',s.id)}
    await DB.del('projects',p.id);scenes=scenes.filter(s=>s.projectId!==p.id);projects=projects.filter(x=>x!==p)}
  $('#psDel').hidden=true;
  $('#psDel').addEventListener('click',async e=>{if(!PR||!PR.path)return;e.stopImmediatePropagation();
    const o=await ask(`Remove “${PR.name}” from the list?`,[{type:'note',text:`The project folder and all its files stay where they are: ${PR.path}. Open the project again any time with Open project….`}],'Remove');if(!o)return;
    $('#dProj').close();await window.__crFlush();clearRefs();const p=PR;stopPlay();PR=null;SC=null;tl.innerHTML='';await forget(p);try{await gc()}catch(x){}updProjUI();showSplash();toast(`“${p.name}” removed from the list`)},true);

  /* ---- Recent projects: folders shown, Clear history ---- */
  {const r0=renderRecent;renderRecent=function(){r0();const list=[...projects].sort((a,b)=>b.opened-a.opened);
    $$('#recent .rp').forEach((b,i)=>{const p=list[i];if(!p)return;const m=b.querySelector('.rptx span');if(!m)return;m.textContent=m.textContent.replace(/ · folder: .*$/,'')+(p.path?' · '+p.path:' · kept in the app only')});
    let c=$('#spClear');if(!c){$('#spOpen').insertAdjacentHTML('afterend','<button id="spClear" title="Empty this list. Project folders stay on disk.">Clear history</button>');c=$('#spClear');c.addEventListener('click',clearHistory)}
    c.hidden=!list.some(p=>p.path&&p!==PR)}}
  async function clearHistory(){const L=projects.filter(p=>p.path&&p!==PR);if(!L.length)return;
    const kept=projects.filter(p=>!p.path).length;
    const o=await ask('Clear the list of recent projects?',[{type:'note',text:`${L.length} project${L.length===1?'':'s'} will leave the list${PR?' (the open one stays)':''}. Their folders and files stay on disk; open them again with Open project….${kept?` ${kept} project${kept===1?' is':'s are'} kept only in the app and stay${kept===1?'s':''} in the list.`:''}`}],'Clear');if(!o)return;
    setBusy('Clearing…',.3);try{for(const p of L)await forget(p);await gc()}catch(e){}hideBusy();renderRecent();toast('History cleared')}

  /* the Delete text in browser storage terms does not fit here */
  {const u=updDir;updDir=function(){u()}}
}
