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
  const zip=fs.find(f=>/\.(zip|cranim|hfproj)$/i.test(f.name)),aud=fs.find(f=>f.type.startsWith('audio/')),vid=fs.find(f=>f.type.startsWith('video/'));
  if(zip)return importZip(zip);if(aud)return setAudio(aud);if(vid)return setRefVideo(vid);return importImages(fs);
}
async function doPNG(o){
  const n=len(),hasFS=!!window.showDirectoryPicker;
  if(!hasFS)o.dest='zip';
  const base=o.prefix+(o.vtag||''),prefix=base,digits=clamp(Math.round(o.pad)||4,1,8);
  let a=0,b=n-1;if(o.range==='io'){a=SC.inP??0;b=SC.outP??n-1}
  const list=[],gains=o.deflick?await flickerGains():null;let num=Math.max(0,Math.round(o.start)||0);
  for(let i=a;i<=b;i++){const f=SC.frames[i];for(let r=0;r<(o.expand?f.hold:1);r++)list.push({id:f.id,st:o.stab?stCur(f):null,gn:gains?gains.get(f.id):null,name:`${prefix}_${String(num++).padStart(digits,'0')}.png`})}
  const pngCache=new Map(),pngOf=async it=>{if((!it.st||(!it.st.a&&!it.st.tx&&!it.st.ty))&&!it.gn)return(await frameRec(it.id)).png;let b=pngCache.get(it.id);if(!b){b=await stRender(it.id,it.st,it.gn);pngCache.set(it.id,b)}return b};
  try{
    if(o.dest==='dir'){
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
  if(m.refKind==='video'){const rb=await zr.get(pre+'ref.bin');if(rb)await DB.put('blobs',{kind:'video',blob:new Blob([rb]),name:m.refName},'ref:'+sid)}
  else if(m.refKind==='seq'){const names=zr.names.filter(x=>x.startsWith(pre+'refseq/')).sort(natural);
    for(let i=0;i<names.length;i++){const b=await zr.get(names[i]);await DB.put('blobs',{prev:new Blob([b],{type:'image/jpeg'})},`rs:${sid}:${i}`)}
    if(names.length)await DB.put('blobs',{kind:'seq',count:names.length,name:m.refName},'ref:'+sid)}
  else{const rb=await zr.get(pre+'ref.bin');if(rb){try{const bmp=await createImageBitmap(rb);const prev=await toBlob(scaled(bmp,bmp.width,bmp.height,1280),'image/jpeg',.85);bmp.close();
    await DB.put('blobs',{prev},`rs:${sid}:0`);await DB.put('blobs',{kind:'seq',count:1,name:'image'},'ref:'+sid)}catch(e){}}}
}
async function importZip(file){
  try{
    setBusy('Reading archive…',0);const zr=await readZip(file),pj=await zr.get('project.json');
    if(!pj){hideBusy();if(!SC)return toast('This is not a Cranimator project file');const files=await zipImages(file);if(!files.length)return toast('No images in the archive');return importImages(files)}
    const meta=JSON.parse(await pj.text());if(!['Cranimator','Holdframe','StopFrame'].includes(meta.app))throw new Error('this is not a Cranimator project');
    const legacy=!meta.scenes,items=legacy?[meta]:meta.scenes,pi=legacy?{name:meta.scene.name,res:SET.res,fps:meta.scene.fps}:meta.project;
    const p=newProjObj(uniqName(pi.name||'Imported project'),pi.res||SET.res,pi.fps||12,null);
    const ids=[...new Set(items.flatMap(m=>m.scene.frames.map(f=>f.id)))],ok=new Set();
    for(let k=0;k<ids.length;k++){const id=ids[k];setBusy(`Loading frames ${k+1} of ${ids.length}`,k/ids.length);
      if(await DB.get('blobs',id)){ok.add(id);continue}
      const png=await zr.get(`frames/${id}.png`);if(!png)continue;const pb=new Blob([png],{type:'image/png'}),bmp=await createImageBitmap(pb);
      const d=await derivs(bmp,bmp.width,bmp.height);await DB.put('blobs',{png:pb,...d,w:bmp.width,h:bmp.height},id);bmp.close();ok.add(id)}
    const now=Date.now();
    for(let i=0;i<items.length;i++){const m=items[i];setBusy(`Loading scene ${i+1} of ${items.length}`,i/items.length);
      const s={...newSceneObj('Scene'),...m.scene,id:uid(),projectId:p.id,created:now+i};if(!Array.isArray(s.refs))s.ref={...REFDEF,...(s.ref||{})};s.frames=s.frames.filter(f=>ok.has(f.id));
      await importSceneExtras(zr,m,legacy?'':`scenes/${m.scene.id}/`,s.id);scenes.push(s);await DB.put('scenes',s)}
    projects.push(p);await DB.put('projects',p);hideBusy();await openProject(p);toast(`Project “${p.name}” opened: ${items.length} scene${items.length===1?'':'s'}`);
  }catch(e){hideBusy();toast('Could not open: '+e.message,5000)}
}
$('#fProj').accept='.cranim,.hfproj,.zip';$('#fImg').accept='image/*,.zip,.cranim,.hfproj';
$('#fProj').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)importZip(f)});
window.addEventListener('dragover',e=>{if(!dragFrom&&!dragLive&&e.dataTransfer.types.includes('Files'))e.preventDefault()});
window.addEventListener('drop',e=>{if(dragFrom||dragLive||!e.dataTransfer.files.length)return;if(!$('#splash').hidden){e.preventDefault();const z=[...e.dataTransfer.files].find(f=>/\.(zip|cranim|hfproj)$/i.test(f.name));if(z)importZip(z);return}e.preventDefault();handleFiles([...e.dataTransfer.files])});

