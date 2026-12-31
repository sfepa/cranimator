/* ---------- toasts, dialogs, progress ---------- */
function toast(msg,ms=3200){const d=document.createElement('div');d.textContent=msg;$('#toast').append(d);setTimeout(()=>d.remove(),ms)}
/* a toast with one button, e.g. Show in folder after an export */
function toastAct(msg,label,fn,ms=8000){const d=document.createElement('div');d.className='act';const t=document.createElement('span');t.textContent=msg;
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{d.remove();fn()};d.append(t,b);$('#toast').append(d);setTimeout(()=>d.remove(),ms)}
let cancelFlag=false;
function setBusy(t,f,cancellable){$('#busy').classList.add('show');$('#busyT').textContent=t;$('#busyP').value=f||0;if(cancellable!==undefined){$('#busyX').hidden=!cancellable;if(cancellable)cancelFlag=false}}
function hideBusy(){$('#busy').classList.remove('show');$('#busyX').hidden=true}
$('#busyX').addEventListener('click',()=>{cancelFlag=true;$('#busyT').textContent='Cancelling…'});
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
/* a click outside an open dialog closes it, like Close or Esc (only when the press also started outside) */
{const out=(d,e)=>{const r=d.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom};let down=null;
  document.addEventListener('pointerdown',e=>{const d=e.target;down=d&&d.tagName==='DIALOG'&&d.open&&out(d,e)?d:null},true);
  document.addEventListener('click',e=>{const d=e.target;if(!d||d.tagName!=='DIALOG'||!d.open||d!==down||!out(d,e))return;down=null;if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close()},true)}
function ask(title,fields,ok='OK'){
  return new Promise(res=>{
    const d=$('#dlg'),body=$('#dlgB');$('#dlgT').textContent=title;body.textContent='';
    for(const f of fields){
      if(f.type==='note'){const p=document.createElement('p');p.className='hint'+(f.live?' live':'');p.textContent=f.text||'';if(f.live)p._live=f.live;if(f.when)p.dataset.when=f.when.join(' ');body.append(p);if(f.desc&&window.descify)descify(p);continue}
      const l=document.createElement('label');l.className='fld'+(f.type==='checkbox'?' ck':f.type==='path'?' pth':'');
      const s=document.createElement('span');s.textContent=f.label;let el;
      if(f.type==='select'){el=document.createElement('select');for(const [v,t,dis] of f.options){const o=document.createElement('option');o.value=v;o.textContent=t;if(dis)o.disabled=true;el.append(o)}}
      else if(f.type==='path'){el=document.createElement('input');el.type='text';el.spellcheck=false;el.autocomplete='off'}
      else{el=document.createElement('input');el.type=f.type||'text';if(f.min!=null)el.min=f.min;if(f.max!=null)el.max=f.max;if(f.step!=null)el.step=f.step}
      el.name=f.name;if(f.disabled)el.disabled=true;
      if(f.type==='checkbox')el.checked=!!f.value;else if(f.value!=null){el.value=f.value;if(f.type==='select'&&(el.selectedIndex<0||el.selectedOptions[0].disabled)){const ok=[...el.options].find(o=>!o.disabled);if(ok)el.value=ok.value}}
      if(f.type==='checkbox')l.append(el,s);
      /* a folder: an address that can be typed, and a button that opens the system folder picker */
      else if(f.type==='path'){const w=document.createElement('span');w.className='pathrow';const b=document.createElement('button');b.type='button';b.className='ib';b.title=f.pick||'Choose a folder';
        b.innerHTML='<svg class="i" aria-hidden="true"><use href="#i-folder"/></svg>';b.addEventListener('click',async e=>{e.preventDefault();const v=await f.browse(el.value);if(v){el.value=v;body.onchange&&body.onchange()}});w.append(el,b);l.append(s,w)}
      else l.append(s,el);
      if(f.when)l.dataset.when=f.when.join(' ');
      body.append(l);
    }
    const vis=()=>{const t=body.querySelector('[name=type]');const tv=t?t.value:'';body.querySelectorAll('[data-when]').forEach(x=>x.style.display=x.dataset.when.split(' ').includes(tv)?'':'none')};
    const vals=()=>{const out={};body.querySelectorAll('[name]').forEach(el=>out[el.name]=el.type==='checkbox'?el.checked:(el.type==='number'?Number(el.value):el.value));return out};
    const live=()=>body.querySelectorAll('p.live').forEach(p=>{try{p.textContent=p._live(vals())}catch(e){}});
    body.onchange=()=>{vis();live()};body.oninput=live;vis();live();
    $('#dlgOk').textContent=ok;d.returnValue='';d.showModal();
    const first=body.querySelector('input:not([type=checkbox]),select');if(first){first.focus();first.select&&first.select()}
    d.onclose=()=>{d.onclose=null;if(d.returnValue!=='ok')return res(null);const out={};
      body.querySelectorAll('[name]').forEach(el=>out[el.name]=el.type==='checkbox'?el.checked:(el.type==='number'?Number(el.value):el.value));res(out)};
  });
}

/* ---------- settings ---------- */
const grayOn=()=>SET.proof==='gray';
const DEF={phoneUrl:'',sigUrl:'',phonePhoto:true,stabOn:false,stabLive:true,stabMarks:true,pathOn:true,pathNums:true,onion:50,onionN:1,onionNext:false,onionMode:'normal',shortN:12,loop:false,ping:false,black:false,toggleHz:4,avg:1,delay:0,blackout:false,shutter:true,expo:1,insert:false,
  grid:'none',cross:false,safe:false,mask:'none',maskOp:70,mirror:false,flipV:false,rot:false,turn:0,shutterSnd:'click',deflick:false,cam:'',res:'1920x1080',cw:64,bright:100,contrast:100,
  drawOn:true,drawOp:100,pathOp:100,pframe:true,camAuto:true,penColor:'#ff3b30',penSize:2,vol:80,mute:false,hires:false,ivSec:5,ivCount:100,tab:'shoot',histMode:'rgb',exp:null,th:76,side:true,ui:'both',v:9,rtMin:false,hints:false,liveLock:true,onionOn:true,onionNextN:0,proof:'off',proofLast:'matte',keyColor:'#00b140',keyTol:30,keySoft:20,spill:true,keyBg:'checker',bwThr:50,bwSoft:8,gray:false};
const SET={...DEF};
let savedV=0;try{const sv=JSON.parse(localStorage.getItem('sf.set')||'{}');savedV=sv.v||0;Object.assign(SET,sv)}catch(e){}
const saveSet=()=>{try{localStorage.setItem('sf.set',JSON.stringify(SET))}catch(e){}try{keepView()}catch(e){}};
/* what is switched on while working (onion, stabilization, frames and guides, loop, proof, orientation…) belongs to the project:
   a new project starts with all of it off, a project in work keeps its own */
const PVIEW={onionOn:false,onionNext:false,stabOn:false,pframe:true,penColor:'#ff3b30',grid:'none',cross:false,safe:false,mask:'none',loop:false,ping:false,black:false,proof:'off',deflick:false,mirror:false,flipV:false,turn:0,insert:false,
  /* also kept by each project (from 0.19.0): onion strength and frame counts, Short play length, Toggle speed, timeline frame size, capture settings */
  onion:50,onionN:1,onionNextN:0,shortN:12,toggleHz:4,cw:64,shutterSnd:'click',delay:0,avg:1};
function keepView(){if(!PR)return;const v={};for(const k in PVIEW)v[k]=SET[k];if(JSON.stringify(v)===JSON.stringify(PR.view||null))return;PR.view=v;saveProj()}
function applyView(p){if(!p.view){p.view={};for(const k in PVIEW)p.view[k]=SET[k]}/* a project from before: keeps what was on */
  /* a setting the project has not kept yet (added in a later version) stays as it is now, and the project keeps it from here on */
  const ch=[];for(const k in PVIEW){if(!(k in p.view)){p.view[k]=SET[k];continue}const v=p.view[k];if(SET[k]!==v){SET[k]=v;ch.push(k)}}return ch}
if(savedV<5){SET.ui='both';SET.v=5;saveSet()}
if(SET.rot){SET.turn=180;SET.rot=false;saveSet()}
if(SET.shutter===false&&savedV<10){SET.shutterSnd='off'}if(savedV<10){SET.v=10;saveSet()}
if(!SET.bestQ){SET.appShot='best';SET.phonePhoto=true;SET.phoneFrame=false;SET.bestQ=1;saveSet()}/* On Capture: best quality by default (once; later choices are kept) *//* the old Rotate 180° box becomes the Rotate list */
if(savedV<7){SET.hints=false;SET.v=7;saveSet()}
if(savedV<8){SET.insert=false;SET.liveLock=true;SET.onionOn=true;SET.v=8;saveSet()}
if(savedV<9){SET.penSize=2;SET.v=9;saveSet()}
if(SET.liveLock)SET.insert=false;
const REFDEF={on:true,op:50,blend:'normal',x:0,y:0,scale:100,rot:0,fx:false,fy:false,offset:0,step:1,loop:false,min:false};

/* ---------- IndexedDB ---------- */
const DB={db:null,
  open(){return new Promise((res,rej)=>{const r=indexedDB.open('stopframe',2);r.onupgradeneeded=()=>{const d=r.result,has=n=>d.objectStoreNames.contains(n);if(!has('scenes'))d.createObjectStore('scenes',{keyPath:'id'});if(!has('blobs'))d.createObjectStore('blobs');if(!has('projects'))d.createObjectStore('projects',{keyPath:'id'})};r.onsuccess=()=>{this.db=r.result;res()};r.onerror=()=>rej(r.error)})},
  st(s,m){return this.db.transaction(s,m||'readonly').objectStore(s)},
  w(r){return new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})},
  get(s,k){return this.w(this.st(s).get(k))},put(s,v,k){return this.w(this.st(s,'readwrite').put(v,k))},
  del(s,k){return this.w(this.st(s,'readwrite').delete(k))},all(s){return this.w(this.st(s).getAll())},keys(s){return this.w(this.st(s).getAllKeys())}};

/* ---------- state ---------- */
let scenes=[],SC=null;
const S={pos:0,sel:new Set(),anchor:null,insAt:null,toggleHeld:false,auto:false,zoom:1,mx:.5,my:.5,cum:[0],refMove:false};
let undoS=[],redoS=[],CLIP=[];
const tl=$('#tl'),vc=$('#view'),vx=vc.getContext('2d'),video=$('#vid');
const len=()=>SC?SC.frames.length:0;
const insIdx=()=>(SET.insert&&S.insAt!=null)?clamp(S.insAt,0,len()):len();
const exAt=i=>S.cum[i]??0;

