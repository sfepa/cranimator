/* ---------- start ---------- */
/* Tools → Camera: Camera… is the main button of the tab — green, with the camera icon (made in 16p, after the icons) */
{const b=$('#bPhoneC'),r=$('#bCamRe');if(b){setBtn(b,'camera','Camera…');b.classList.add('go');if(r)r.before(b)}}
async function gc(){
  const used=new Set();for(const s of scenes)for(const f of s.frames)used.add(f.id);
  for(const k of await DB.keys('blobs'))if(typeof k==='string'&&!k.includes(':')&&!used.has(k))await DB.del('blobs',k);
}
async function init(){
  syncUI();showTab(SET.tab);requestAnimationFrame(loop);
  try{await DB.open()}catch(e){toast('Browser storage unavailable: '+e.message,8000);return}
  scenes=(await DB.all('scenes')).sort((a,b)=>a.created-b.created);projects=await DB.all('projects');
  const orphan=scenes.filter(s=>!s.projectId||!projects.some(p=>p.id===s.projectId));
  if(orphan.length){const p=newProjObj(uniqName('My project'),SET.res,orphan[orphan.length-1].fps||12,null);
    try{const d=await DB.get('blobs','cfg:dir');if(d){p.dir=d;await DB.del('blobs','cfg:dir')}}catch(e){}
    try{p.lastScene=localStorage.getItem('sf.scene')}catch(e){}
    projects.push(p);await DB.put('projects',p);for(const s of orphan){s.projectId=p.id;await DB.put('scenes',s)}}
  try{await gc()}catch(e){}
  showSplash();
  /* no camera is opened by itself: the view offers the Camera dialog, with the last camera chosen in it */
  updCam();
}
init();
