/* ---------- desktop app (Electron): its own storage on this computer, last changes written before the window closes ---------- */
window.__crFlush=async()=>{try{await flushSave();if(projSaveT){clearTimeout(projSaveT);projSaveT=null;if(PR)await DB.put('projects',PR)}}catch(e){}};
if(window.crDesktop){
  document.body.classList.add('desktop');
  const HERE='In the app (this computer)';
  {const u=updNpDir;updNpDir=function(){u();if(!npDir)$('#npDir').textContent=HERE}}
  {const u=updPsDir;updPsDir=function(){u();if(!PR.dir)$('#psDir').textContent=HERE}}
  {const u=updDir;updDir=function(){u();if(!(PR&&PR.dir))$('#dirName').textContent='This project has no folder on disk: it is kept in the app’s data folder (Project → Open data folder).'}}
  $('#psDirOff').textContent='Keep in the app only';
  $('#npDir').textContent=HERE;
  $('[data-pm=settings]').insertAdjacentHTML('afterend','<button data-pm="data">Open data folder</button>');
  $('#projMenu').addEventListener('click',e=>{if(e.target.closest('[data-pm=data]')){e.stopImmediatePropagation();closeMenus();crDesktop.openDataFolder()}},true);
  $('#dAbout .hint').insertAdjacentHTML('afterend','<p class="hint" id="abDesk"></p>');
  crDesktop.info().then(i=>{$('#abDesk').textContent=`Desktop app${i.portable?' (portable)':''}. Projects, frames and settings are saved automatically in ${i.dataDir}`}).catch(()=>{});
}
