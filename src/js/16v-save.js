/* ---------- Save button in the top bar: turns amber, then red, while the project file stays unsaved ---------- */
document.querySelector('#i-logo').parentNode.insertAdjacentHTML('beforeend','<symbol id="i-save" viewBox="0 0 24 24"><path d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></symbol>');
$('#bProjMenu').parentNode.insertAdjacentHTML('afterend','<button id="bSave" class="savebtn">Save</button>');
const bSave=$('#bSave');setBtn(bSave,'save','Save');
const SV={quiet:0,
  all(){try{return JSON.parse(localStorage.getItem('hf.saved')||'{}')}catch(e){return{}}},
  rec(){return PR?(SV.all()[PR.id]||{}):{}},
  put(r){if(!PR)return;const a=SV.all();a[PR.id]=r;try{localStorage.setItem('hf.saved',JSON.stringify(a))}catch(e){}}};
const durTxt=ms=>{const m=Math.floor(ms/60000);return m<1?'less than a minute':m<60?m+' min':Math.floor(m/60)+' h '+(m%60)+' min'};
function markDirty(){if(!PR||Date.now()<SV.quiet)return;const r=SV.rec();if(!r.d){r.d=Date.now();SV.put(r);updSave()}}
function markSaved(){if(!PR)return;SV.quiet=Date.now()+2500;SV.put({s:Date.now()});updSave()}
function updSave(){const r=SV.rec(),now=Date.now(),age=r.d?now-r.d:0;
  bSave.disabled=!PR;bSave.classList.toggle('dirty',!!r.d);
  bSave.classList.toggle('warn',!!r.d&&age>=10*60000&&age<30*60000);bSave.classList.toggle('alert',!!r.d&&age>=30*60000);
  const t=(r.d?'Unsaved changes for '+durTxt(age):'No unsaved changes')+' · '+(r.s?'project file saved '+durTxt(now-r.s)+' ago':'project file not saved yet')+' (Ctrl+S)';
  bSave.dataset.tt=t;bSave.title=t;bSave.setAttribute('aria-label','Save — '+t)}
bSave.addEventListener('click',()=>exportProject());
{const put0=DB.put.bind(DB);DB.put=(s,v,k)=>{if(s!=='projects')markDirty();return put0(s,v,k)}}
{const op=openProject;openProject=async function(p){SV.quiet=Date.now()+60000;try{return await op(p)}finally{SV.quiet=Date.now()+1500;updSave()}}}
setInterval(updSave,5000);updSave();
