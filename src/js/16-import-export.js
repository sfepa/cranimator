/* ---------- import / export ---------- */
const extType=n=>/\.png$/i.test(n)?'image/png':/\.jpe?g$/i.test(n)?'image/jpeg':/\.webp$/i.test(n)?'image/webp':/\.bmp$/i.test(n)?'image/bmp':/\.gif$/i.test(n)?'image/gif':'';
async function importImages(files){
  files=[...files].filter(f=>(f.type||extType(f.name)).startsWith('image/')).sort((a,b)=>natural(a.name,b.name));
  if(!files.length)return toast('No images found');
  pushUndo();let at=insIdx(),done=0;
  try{for(const f of files){
    setBusy(`Importing ${done+1} of ${files.length}`,done/files.length);
    const bmp=await createImageBitmap(f),w=bmp.width,h=bmp.height;let png=f;
    if((f.type||extType(f.name))!=='image/png'){const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(bmp,0,0);png=await toBlob(c,'image/png')}
    else png=new Blob([f],{type:'image/png'});
    const id=await storeFrame(png,bmp,w,h,'import');bmp.close();
    if(!SC.w){SC.w=w;SC.h=h;ensureDrawSize()}
    SC.frames.splice(at++,0,{id,hold:1,note:''});done++;
  }}catch(e){toast('Import error: '+e.message)}
  finally{hideBusy()}
  if(SET.insert)S.insAt=at;S.pos=len();S.sel.clear();changed();toast(`Frames added: ${done}`);
}
$('#fImg').addEventListener('change',e=>{const fs=[...e.target.files];e.target.value='';handleFiles(fs)});
async function handleFiles(fs){
  const zip=fs.find(f=>/\.(zip|cranim)$/i.test(f.name)),aud=fs.find(f=>f.type.startsWith('audio/')),vid=fs.find(f=>f.type.startsWith('video/'));
  if(zip)return importZip(zip);if(aud)return setAudio(aud);if(vid)return setRefVideo(vid);return importImages(fs);
}
async function doPNG(o){
  const n=len(),hasFS=!!window.showDirectoryPicker;
  if(o.to)o.dest='to';else if(!hasFS)o.dest='zip';
  const base=o.prefix+(o.vtag||''),prefix=base,digits=clamp(Math.round(o.pad)||4,1,8);
  let a=0,b=n-1;if(o.range==='io'){[a,b]=ioFrames()}
  const list=[],gains=o.deflick?await flickerGains():null;let num=Math.max(0,Math.round(o.start)||0);
  for(let i=a;i<=b;i++){const f=SC.frames[i];for(let r=0;r<(o.expand?f.hold:1);r++)list.push({id:f.id,st:o.stab&&!f.stOff?stCur(f):null,gn:gains?gains.get(f.id):null,name:`${prefix}_${String(num++).padStart(digits,'0')}.png`})}
  const PW=o.psize==='proj'&&PR?resWH(PR.res):null;
  const pngCache=new Map(),pngOf=async it=>{if(!PW&&(!it.st||(!it.st.a&&!it.st.tx&&!it.st.ty))&&!it.gn)return(await frameRec(it.id)).png;let b=pngCache.get(it.id);if(!b){b=PW?await projRender(it.id,it.st,it.gn,PW[0],PW[1]):await stRender(it.id,it.st,it.gn);pngCache.set(it.id,b)}return b};
  try{
    if(o.dest==='to'){
      /* desktop: straight into the folder from the Export window; with _vNN the files go into their own folder */
      const dir=o.vtag?o.to+'/'+base:o.to;
      if(!o.vtag&&await expDest.exists(dir,list[0].name)&&!await ask('Replace files?',[{type:'note',text:`${list[0].name} and the files after it are already in ${dir}. They will be replaced.`}],'Replace'))return;
      for(let k=0;k<list.length;k++){setBusy(`Writing ${k+1} of ${list.length}`,k/list.length);await expDest.write(dir,list[k].name,await pngOf(list[k]))}
      expDest.done(dir,`Done: ${list.length} PNG files`);
    }else if(o.dest==='dir'){
      let dir=await showDirectoryPicker({mode:'readwrite',id:'sf-export'});
      if(o.vtag)dir=await dir.getDirectoryHandle(base,{create:true});
      for(let k=0;k<list.length;k++){setBusy(`Writing ${k+1} of ${list.length}`,k/list.length);const png=await pngOf(list[k]);
        const fh=await dir.getFileHandle(list[k].name,{create:true}),w=await fh.createWritable();await w.write(png);await w.close()}
      toast(`Done: ${list.length} PNG files in “${dir.name}”`,5000);
    }else{
      const z=new ZipW(),crcs=new Map();let size=0;
      for(let k=0;k<list.length;k++){setBusy(`Packing ${k+1} of ${list.length}`,k/list.length);const png=await pngOf(list[k]);
        let c=crcs.get(list[k].id);if(c==null){c=crc32(new Uint8Array(await png.arrayBuffer()));crcs.set(list[k].id,c)}z.add(list[k].name,png,c);size+=png.size}
      if(size>4e9){toast('Too much data for a ZIP (over 4 GB) — export to a folder instead',6000);return}
      download(z.blob(),`${base}.zip`);toast(`Done: ${list.length} PNG files in the archive`);
    }
  }catch(e){if(e.name!=='AbortError')toast('Export error: '+e.message)}
  finally{hideBusy()}
}

async function addBlob(z,name,blob){z.add(name,blob,crc32(new Uint8Array(await blob.arrayBuffer())))}
async function exportProject(){
  if(!PR)return;await flushSave();const z=new ZipW(),list=projScenes(),meta={app:'Cranimator',version:3,appVersion:VERSION,project:{name:PR.name,res:PR.res,fps:PR.fps},scenes:[]};
  const ids=[...new Set(list.flatMap(s=>s.frames.map(f=>f.id)))],ownSc=new Map();for(const x of list)for(const f of x.frames)if(!ownSc.has(f.id))ownSc.set(f.id,x);
  try{
    for(let k=0;k<ids.length;k++){setBusy(`Packing frames ${k+1} of ${ids.length}`,k/ids.length);const r=await frameRec(ids[k],ownSc.get(ids[k]));if(r&&r.png)await addBlob(z,`frames/${ids[k]}.png`,r.png)}
    for(const s of list){const m={scene:s},pre=`scenes/${s.id}/`;
      const au=await DB.get('blobs','audio:'+s.id);if(au){m.audioName=au.name;await addBlob(z,pre+'audio.bin',au.blob)}
      const dr=await DB.get('blobs','draw:'+s.id);if(dr)await addBlob(z,pre+'draw.png',dr.blob);
      await migrateRefs(s);
      for(const l of s.refs||[]){
        if(l.kind==='video'){const r=await DB.get('blobs',`rv:${s.id}:${l.id}`);if(r)await addBlob(z,`${pre}refs/${l.id}.bin`,r.blob)}
        else for(let i=0;i<(l.count||0);i++){setBusy(`Packing reference ${i+1} of ${l.count}`,i/l.count);const r=await DB.get('blobs',`rs:${s.id}:${l.id}:${i}`);if(r)await addBlob(z,`${pre}refs/${l.id}/${String(i).padStart(5,'0')}.jpg`,r.prev)}}
      meta.scenes.push(m)}
    await addBlob(z,'project.json',new Blob([JSON.stringify(meta)],{type:'application/json'}));
    const blob=z.blob(),fname=`${safeName(PR.name)}.cranim`;
    if(PR.dir&&await dirPerm(PR.dir)){setBusy('Writing to the project folder…',.99);const fh=await PR.dir.getFileHandle(fname,{create:true}),w=await fh.createWritable();await w.write(blob);await w.close();toast(`Project saved to “${PR.dir.name}/${fname}”`,5000)}
    else{download(blob,fname);toast('Project saved as '+fname)}
  }catch(e){toast('Could not save the project: '+e.message)}finally{hideBusy()}
}
async function importSceneExtras(zr,m,pre,sid){
  if(Array.isArray(m.scene&&m.scene.refs)){
    for(const l of m.scene.refs){
      if(l.kind==='video'){const b=await zr.get(`${pre}refs/${l.id}.bin`);if(b)await DB.put('blobs',{blob:new Blob([b])},`rv:${sid}:${l.id}`)}
      else{const names=zr.names.filter(x=>x.startsWith(`${pre}refs/${l.id}/`)).sort(natural);for(let i=0;i<names.length;i++){const b=await zr.get(names[i]);await DB.put('blobs',{prev:new Blob([b],{type:'image/jpeg'})},`rs:${sid}:${l.id}:${i}`)}l.count=names.length}}
  }
  const au=await zr.get(pre+'audio.bin');if(au)await DB.put('blobs',{blob:new Blob([au]),name:m.audioName||'audio'},'audio:'+sid);
  const dr=await zr.get(pre+'draw.png');if(dr)await DB.put('blobs',{blob:new Blob([dr],{type:'image/png'})},'draw:'+sid);
}
/* A project made by the desktop app is a folder: its .cranim is a small text file, and the shots lie next to it.
   The browser cannot read the neighbours of one chosen file, so it asks for the folder itself. */
async function askProjectFolder(file){let d=null;try{d=JSON.parse(await file.text())}catch(e){}
  if(!d||d.app!=='Cranimator'||d.format!=='folder')return toast('Could not open: this is not a Cranimator project file',5000);
  const nm=(d.project&&d.project.name)||file.name.replace(/\.cranim$/i,'');
  const ok=await ask('Open the project folder',[{type:'note',text:`“${file.name}” belongs to a project folder made by the Cranimator desktop app: the shots are kept next to it, in sc01_cap and the other folders. Choose the folder “${nm}” itself, the one that holds this file. The browser may ask whether this page may read the files: they stay on your computer and are copied into the browser’s storage.`}],'Choose folder…');
  if(ok)$('#fDir').click()}
async function importFolder(files){
  const map=new Map();for(const f of files){const r=(f.webkitRelativePath||f.name).replace(/\\/g,'/'),i=r.indexOf('/');map.set(i>=0?r.slice(i+1):r,f)}
  let data=null;for(const k of [...map.keys()].filter(k=>!k.includes('/')&&/\.cranim$/i.test(k))){try{const d=JSON.parse(await map.get(k).text());if(d.app==='Cranimator'&&d.format==='folder'){data=d;break}}catch(e){}}
  if(!data)return toast('This folder has no project file from the Cranimator desktop app. Choose the folder that holds the .cranim file.',7000);
  try{
    const pd=data.project||{},p=newProjObj(uniqName(pd.name||'Project'),pd.res||SET.res,pd.fps||12,null);
    const list=(data.scenes||[]).map(sc=>({...newSceneObj('Scene'),...sc,projectId:p.id,id:scenes.some(x=>x.id===sc.id)?uid():sc.id}));
    const need=[];for(const sc of list)for(const f of sc.frames)if(!need.some(x=>x[0]===f.id))need.push([f.id,sc]);
    const ok=new Set();let miss=0;
    for(let k=0;k<need.length;k++){const [id,sc]=need[k];setBusy(`Reading frames ${k+1} of ${need.length}`,k/Math.max(1,need.length));
      const had=await DB.get('blobs',id);if(had&&had.png){ok.add(id);continue}
      const file=map.get(sc.ff&&sc.ff[id]);if(!file){miss++;continue}
      const pb=new Blob([await file.arrayBuffer()],{type:'image/png'}),bmp=await createImageBitmap(pb);
      const d=await derivs(bmp,bmp.width,bmp.height);await DB.put('blobs',{png:pb,...d,w:bmp.width,h:bmp.height},id);bmp.close();ok.add(id)}
    const now=Date.now();
    for(let i=0;i<list.length;i++){const sc=list[i];setBusy(`Reading scene ${i+1} of ${list.length}`,i/Math.max(1,list.length));
      sc.frames=sc.frames.filter(f=>ok.has(f.id));if(!Array.isArray(sc.refs))sc.refs=[];sc.created=sc.created||now+i;delete sc.ff;
      const pre=scTag(sc)+'_media/',rd=async k=>new Blob([await map.get(k).arrayBuffer()]);
      for(const k of [...map.keys()].filter(k=>k.startsWith(pre))){const rest=k.slice(pre.length);
        if(/^audio\./.test(rest))await DB.put('blobs',{blob:await rd(k),name:sc.audioName||rest},'audio:'+sc.id);
        else if(rest==='drawing.png')await DB.put('blobs',{blob:new Blob([await map.get(k).arrayBuffer()],{type:'image/png'})},'draw:'+sc.id);
        else if(/^ref_[^/]+\.[a-z0-9]+$/i.test(rest))await DB.put('blobs',{blob:await rd(k)},`rv:${sc.id}:${rest.slice(4).replace(/\.[^.]*$/,'')}`)}
      for(const l of sc.refs){if(l.kind==='video')continue;const J=[...map.keys()].filter(k=>k.startsWith(`${pre}ref_${l.id}/`)&&/\.jpe?g$/i.test(k)).sort(natural);
        for(let j=0;j<J.length;j++)await DB.put('blobs',{prev:new Blob([await map.get(J[j]).arrayBuffer()],{type:'image/jpeg'})},`rs:${sc.id}:${l.id}:${j}`);if(J.length)l.count=J.length}
      scenes.push(sc);await DB.put('scenes',sc)}
    if(pd.lastScene){const i=(data.scenes||[]).findIndex(x=>x.id===pd.lastScene);p.lastScene=i>=0?list[i].id:null}
    projects.push(p);await DB.put('projects',p);hideBusy();await openProject(p);
    toast(`Project “${p.name}” opened: ${list.length} scene${list.length===1?'':'s'}`+(miss?`; ${miss} frame${miss===1?' was':'s were'} not found in the folder`:''),miss?7000:4000);
  }catch(e){hideBusy();toast('Could not open: '+e.message,6000)}
}
$('#fDir').addEventListener('change',e=>{const L=[...e.target.files];e.target.value='';if(L.length)importFolder(L)});
async function importZip(file){
  try{
    const head=new Uint8Array(await file.slice(0,1).arrayBuffer());if(head[0]===0x7b)return askProjectFolder(file);
    setBusy('Reading archive…',0);const zr=await readZip(file),pj=await zr.get('project.json');
    if(!pj){hideBusy();if(!SC)return toast('This is not a Cranimator project file');const files=await zipImages(file);if(!files.length)return toast('No images in the archive');return importImages(files)}
    const meta=JSON.parse(await pj.text());if(meta.app!=='Cranimator'||!meta.scenes)throw new Error('this is not a Cranimator project');
    const items=meta.scenes,pi=meta.project;
    const p=newProjObj(uniqName(pi.name||'Imported project'),pi.res||SET.res,pi.fps||12,null);
    const ids=[...new Set(items.flatMap(m=>m.scene.frames.map(f=>f.id)))],ok=new Set();
    for(let k=0;k<ids.length;k++){const id=ids[k];setBusy(`Loading frames ${k+1} of ${ids.length}`,k/ids.length);
      if(await DB.get('blobs',id)){ok.add(id);continue}
      const png=await zr.get(`frames/${id}.png`);if(!png)continue;const pb=new Blob([png],{type:'image/png'}),bmp=await createImageBitmap(pb);
      const d=await derivs(bmp,bmp.width,bmp.height);await DB.put('blobs',{png:pb,...d,w:bmp.width,h:bmp.height},id);bmp.close();ok.add(id)}
    const now=Date.now();
    for(let i=0;i<items.length;i++){const m=items[i];setBusy(`Loading scene ${i+1} of ${items.length}`,i/items.length);
      const s={...newSceneObj('Scene'),...m.scene,id:uid(),projectId:p.id,created:now+i};if(!Array.isArray(s.refs))s.refs=[];s.frames=s.frames.filter(f=>ok.has(f.id));
      await importSceneExtras(zr,m,`scenes/${m.scene.id}/`,s.id);scenes.push(s);await DB.put('scenes',s)}
    projects.push(p);await DB.put('projects',p);hideBusy();await openProject(p);toast(`Project “${p.name}” opened: ${items.length} scene${items.length===1?'':'s'}`);
  }catch(e){hideBusy();toast('Could not open: '+e.message,5000)}
}
$('#fProj').accept='.cranim,.zip';$('#fImg').accept='image/*,.zip,.cranim';
$('#fProj').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)importZip(f)});
window.addEventListener('dragover',e=>{if(!dragFrom&&!dragLive&&e.dataTransfer.types.includes('Files'))e.preventDefault()});
window.addEventListener('drop',e=>{if(dragFrom||dragLive||!e.dataTransfer.files.length)return;if(!$('#splash').hidden){e.preventDefault();const z=[...e.dataTransfer.files].find(f=>/\.(zip|cranim)$/i.test(f.name));if(z)importZip(z);return}e.preventDefault();handleFiles([...e.dataTransfer.files])});

