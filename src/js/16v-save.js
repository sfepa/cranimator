/* ---------- Save project as…: a full copy under a new name (in Recent projects and as a .cranim file) ---------- */
{const b=$('[data-pm=save]');if(b){b.textContent='Save project as…';b.title='Make a copy of the project under a new name and save it as a file'}}
$('#projMenu').addEventListener('click',e=>{if(e.target.closest('[data-pm=save]')){e.stopImmediatePropagation();closeMenus();saveProjectAs()}},true);
async function saveProjectAs(){
  if(!PR)return;
  const o=await ask('Save project as',[{name:'name',label:'Name of the copy',value:uniqName(PR.name+' copy')},
    {type:'note',text:'The whole project (all scenes, frames, audio, drawings and references) is copied under the new name. The copy appears in Recent projects, is saved as a .cranim file, and you continue working in the copy. The original stays as it was.'}],'Save copy');
  if(!o)return;const name=(o.name||'').trim();if(!name)return toast('Enter a name');
  if(projects.some(p=>p.name===name))return toast(`A project called “${name}” already exists`);
  await flushSave();const src=projScenes(),np={...newProjObj(name,PR.res,PR.fps,PR.dir),lastScene:null};
  try{
    for(let i=0;i<src.length;i++){const a=src[i],s=JSON.parse(JSON.stringify(a));setBusy(`Copying scene ${i+1} of ${src.length}`,i/src.length);
      s.id=uid();s.projectId=np.id;s.created=a.created;if(PR.lastScene===a.id)np.lastScene=s.id;
      for(const k of ['audio:','draw:']){const r=await DB.get('blobs',k+a.id);if(r)await DB.put('blobs',r,k+s.id)}
      for(const l of s.refs||[]){if(l.kind==='seq')for(let j=0;j<(l.count||0);j++){const r=await DB.get('blobs',`rs:${a.id}:${l.id}:${j}`);if(r)await DB.put('blobs',r,`rs:${s.id}:${l.id}:${j}`)}else{const r=await DB.get('blobs',`rv:${a.id}:${l.id}`);if(r)await DB.put('blobs',r,`rv:${s.id}:${l.id}`)}}
      scenes.push(s);await DB.put('scenes',s)}
    projects.push(np);await DB.put('projects',np);hideBusy();await openProject(np);await exportProject();
  }catch(e){hideBusy();toast('Could not copy the project: '+e.message)}
}
