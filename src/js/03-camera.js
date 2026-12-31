/* ---------- camera ---------- */
let stream=null,track=null;
const camReady=()=>video.readyState>=2&&video.videoWidth>0&&!!stream;
/* startCam: keeps the running camera and only changes its resolution when it can; restartCam: always opens the camera again */
async function startCam(){const id=track&&track.getSettings&&track.getSettings().deviceId;
  if(PH.connected||(stream&&track&&track.readyState==='live'&&(!SET.cam||SET.cam===id)))return applyRes();return restartCam()}
async function restartCam(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){toast('This browser gives no camera access. Open the file in Chrome, Edge or Firefox.');return}
  if(PH.connected){phoneSend({t:'bye'});phoneLost('user')}
  {const id=track&&track.getSettings&&track.getSettings().deviceId;if(id&&!SET.cam){SET.cam=id;saveSet()}}
  const had=!!stream;stopCam();if(had)await sleep(300);
  const [w,h]=SET.res.split('x').map(Number);
  const v={width:{ideal:w},height:{ideal:h}};if(SET.cam)v.deviceId={exact:SET.cam};
  for(let k=0;;k++){
    try{stream=await navigator.mediaDevices.getUserMedia({video:v,audio:false});break}
    catch(e){if(e.name!=='NotAllowedError'&&k<2){await sleep(800);continue}
      if(SET.cam&&(e.name==='OverconstrainedError'||e.name==='NotFoundError')){SET.cam='';saveSet();return restartCam()}
      toast('Camera unavailable: '+(e.name==='NotAllowedError'?'access blocked in the browser':e.message));updCam();return}}
  track=stream.getVideoTracks()[0];video.srcObject=stream;try{keepCamDefs(camKey(),track.getSettings())}catch(e){}
  try{await video.play()}catch(e){}
  track.addEventListener('ended',()=>{toast('Camera disconnected');stream=null;updCam()});
  await listCams();buildCamCtl();updCam();
  for(let k=0;k<40&&!video.videoWidth;k++)await sleep(50);
  const gw=video.videoWidth,gh=video.videoHeight;
  if(gw&&gh&&gw*gh<w*h*.9)toast(`The camera gives ${gw}×${gh}, not the ${w}×${h} you chose. Frames will be shot at ${gw}×${gh}. Check the resolution in the camera's own app (for a phone app, a higher resolution may be a paid option).`,9000);
}
async function applyRes(){
  const [w,h]=SET.res.split('x').map(Number);
  if(PH.connected){phoneSend({t:'res',w,h});phoneSend({t:'photoRes',w,h});updCam();return}
  if(!track||!stream)return;
  {const id=track.getSettings().deviceId;if(id&&SET.cam!==id){SET.cam=id;saveSet()}}
  try{await track.applyConstraints({width:{ideal:w},height:{ideal:h}});await sleep(400);const s=track.getSettings();if(s.width===w&&s.height===h){updCam();toast(`Camera switched to ${w}×${h}`);return}}catch(e){}
  await restartCam();
}
/* a camera's own settings, remembered the first time it is ever opened here, so Reset can go back to them */
const camDefs=(()=>{try{return JSON.parse(localStorage.getItem('cr.camdefs')||'{}')}catch(e){return{}}})();
function keepCamDefs(k,st){if(camDefs[k])return;const o={};for(const x of ['brightness','contrast','saturation','sharpness','zoom','exposureCompensation'])if(st[x]!=null)o[x]=st[x];camDefs[k]=o;try{localStorage.setItem('cr.camdefs',JSON.stringify(camDefs))}catch(e){}}
/* resolution lists: what the camera can give; larger sizes stay selectable but are marked as scaled */
const RES_PROJ=[['1280x720','1280×720 (HD)'],['1920x1080','1920×1080 (Full HD)'],['2560x1440','2560×1440 (QHD)'],['3840x2160','3840×2160 (4K UHD)']];
const RES_STD=[['640x480','640×480'],['1280x720','1280×720 (HD)'],['1920x1080','1920×1080 (Full HD)'],['2560x1440','2560×1440'],['3840x2160','3840×2160 (4K)']];
function camMax(){let c=null;if(PH.connected){const pm=PH.photoMax||PH.photo;if(phoneShot()==='photo'&&pm&&pm.w)return{w:pm.w,h:pm.h};c=PH.caps}else if(track&&track.getCapabilities)try{c=track.getCapabilities()}catch(e){}
  if(!c||!c.width||!c.height||!c.width.max||!c.height.max)return null;return{w:c.width.max,h:c.height.max}}
/* the sizes this camera really gives (largest known): a phone keeps its own shape (4:3) */
function camSizes(){const mx=camMax();if(!mx)return RES_STD.map(([v])=>v);const big=Math.max(mx.w,mx.h),small=Math.min(mx.w,mx.h),a=big/small,out=[];
  if(Math.abs(a-16/9)>.02){for(const w of [640,1280,1600,1920,2048,2560,3264]){if(w>=big)break;out.push(`${w}x${Math.round(w/a/2)*2}`)}}
  else for(const [v] of RES_STD){const [w,h]=resWH(v);if(w<=big&&h<=small)out.push(v)}
  const nat=`${big}x${small}`;if(!out.includes(nat))out.push(nat);return out.sort((x,y)=>{const [a1,b1]=resWH(x),[a2,b2]=resWH(y);return a1*b1-a2*b2})}
/* does a camera size cover the project frame? */
function covers(v){if(!PR)return true;const [w,h]=resWH(v),[pw,ph]=resWH(PR.res),pa=pw/ph;return (pa>w/h?w:h*pa)>=pw-1}
/* Auto: the smallest size of this camera that still covers the project; else its largest */
function autoRes(){if(!PR)return SET.res||'1920x1080';const l=camSizes();return l.find(covers)||l[l.length-1]||(PR?PR.res:'1920x1080')}
function setCamRes(v){if(v==='auto'){SET.camAuto=true;v=autoRes()}else SET.camAuto=false;
  if(PR){const c=SET.camAuto?'auto':v;if(PR.cam!==c){PR.cam=c;saveProj()}}
  if(v!==SET.res)setOpt('res',v);else{saveSet();updResLists()}}
function updResLists(){const mx=camMax(),list=camSizes();
  if(SET.camAuto){const a=autoRes();if(a!==SET.res){clearTimeout(updResLists.t);updResLists.t=setTimeout(()=>{if(SET.camAuto&&autoRes()!==SET.res)setOpt('res',autoRes())},300)}}
  for(const sel of $$('.camres')){sel.textContent='';const a=autoRes(),add=(v,t,title,dim)=>{const o=document.createElement('option');o.value=v;o.textContent=t;if(title)o.title=title;if(dim)o.style.color='#8d9098';sel.append(o)};
    for(const v of list){const [w,h]=resWH(v),nat=mx&&w===Math.max(mx.w,mx.h)&&h===Math.min(mx.w,mx.h),c=covers(v);
      add(v,`${w}×${h}`+(nat?' · camera max':'')+(c?'':' (!)'),c?'':'Smaller than the project: frames will be scaled up on export')}
    if(!list.includes(SET.res)){const [w,h]=resWH(SET.res);add(SET.res,`${w}×${h} · the camera cannot give this`,'',true)}
    sel.value=SET.res}
  for(const sel of [$('#psRes'),$('#npRes')]){if(!sel)continue;const cur=sel.id==='psRes'?(PR?PR.res:'1920x1080'):(sel.value||'1920x1080');sel.textContent='';
    for(const [v,t] of RES_PROJ){const o=document.createElement('option');o.value=v;o.textContent=t;sel.append(o)}
    sel.value=cur;if(sel.selectedIndex<0){const [w,h]=resWH(cur),o=document.createElement('option');o.value=cur;o.textContent=`${w}×${h}`;sel.append(o);sel.value=cur}}
  updResNote()}
$$('.camres').forEach(sel=>sel.addEventListener('change',()=>setCamRes(sel.value)));
/* the warning's text: a box of its own, on top of everything, kept inside the window */
{let tb=null;const show=e=>{const w=e.target.closest('.reswarn');if(!w||!w.dataset.tip)return;const host=w.closest('dialog[open]')||document.body;
    if(!tb){tb=document.createElement('div');tb.id='tipbox'}host.append(tb);tb.textContent=w.dataset.tip;const r=w.getBoundingClientRect(),b=tb.getBoundingClientRect();
    let x=r.right-b.width,y=r.top-b.height-8;if(x<8)x=8;if(x+b.width>innerWidth-8)x=innerWidth-8-b.width;if(y<8)y=r.bottom+8;tb.style.left=x+'px';tb.style.top=y+'px'},
  hide=e=>{if(tb&&e.target.closest('.reswarn'))tb.remove()};
  document.addEventListener('mouseover',show);document.addEventListener('focusin',show);document.addEventListener('mouseout',hide);document.addEventListener('focusout',hide)}
const resWH=v=>(v||'').split('x').map(Number);
const ratioName=(w,h)=>{const a=w/h;for(const [x,n] of [[16/9,'16:9'],[4/3,'4:3'],[1,'1:1'],[3/2,'3:2'],[21/9,'21:9']])if(Math.abs(a-x)<.02)return n;return a.toFixed(2)+':1'};
/* what the camera gives against what the film needs */
function updResNote(){const ws=$$('.reswarn');if(!ws.length)return;let bad=false,t='';
  if(PR){const [pw,ph]=resWH(PR.res),[cw0,ch0]=resWH(SET.res),mx=camMax();let cw=cw0,ch=ch0;
    if(mx){const big=Math.max(mx.w,mx.h),small=Math.min(mx.w,mx.h);if(cw>big||ch>small){const k=Math.min(big/cw,small/ch);cw=Math.round(cw*k);ch=Math.round(ch*k)}
      if(PH.connected){const a=big/small;if(Math.abs(a-cw/ch)>.02){if(a<cw/ch)ch=Math.round(cw/a);else cw=Math.round(ch*a)}}}
    const pa=pw/ph,ca=cw/ch,fw=pa>ca?cw:Math.round(ch*pa),fh=pa>ca?Math.round(cw/pa):ch;bad=fw<pw-1;
    t=`The camera gives ${cw}×${ch}`+(Math.abs(pa-ca)>.01?`; the part inside the project frame is ${fw}×${fh}`:'')+`, smaller than the project ${pw}×${ph}: the film will be scaled up. `+(SET.camAuto?'This camera cannot reach the project size — choose a smaller project size or another camera.':'Choose a larger camera resolution.')}
  ws.forEach(w=>{w.hidden=!bad;w.dataset.tip=t;w.removeAttribute('title');w.setAttribute('aria-label',t)})}
function camKey(){return PH.connected?'phone:'+(PH.label||''):((track&&track.getSettings&&track.getSettings().deviceId)||'cam')}
function stopCam(){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;track=null;video.srcObject=null}
async function listCams(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices)return 0;
  const ds=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
  const sel=$('#camsel');sel.textContent='';
  ds.forEach((d,i)=>{const o=document.createElement('option');o.value=d.deviceId;o.textContent=d.label||('Camera '+(i+1));sel.append(o)});
  if(track){const st=track.getSettings(),lab=track.label||'Current camera';
    let o=[...sel.options].find(x=>st.deviceId&&x.value===st.deviceId)||[...sel.options].find(x=>x.textContent===lab);
    if(o&&!o.textContent.startsWith('Camera '))o.textContent=o.textContent;else if(o)o.textContent=lab;
    if(!o){o=document.createElement('option');o.value=st.deviceId||SET.cam||'';o.textContent=lab;sel.prepend(o)}
    sel.value=o.value;o.selected=true}
  if(!ds.length&&!track){const o=document.createElement('option');o.textContent='No camera found';o.disabled=true;sel.append(o)}
  return ds.length;
}
function updNoCam(){const live=!SC||S.pos>=len();$('#nocam').classList.toggle('hide',!!stream||!live||P.playing)}
function updCam(){try{updTcShot()}catch(e){}
  updResLists();const ok=!!stream;
  updNoCam();
  const s=track&&track.getSettings();
  if(PH.connected){const cs=$('#camsel');let po=cs.querySelector('option[value="__phone"]');if(!po){po=document.createElement('option');po.value='__phone';cs.prepend(po)}po.textContent='Phone: '+(PH.label||'phone');cs.value='__phone';
    const md=phoneShot(),st=PH.settings||{},L=PH.last;
    /* the camera's name is already in the camera list above: this line only tells sizes and timing */
    $('#camInfo').textContent=`live ${video.videoWidth||'?'}×${video.videoHeight||'?'}`+(md==='photo'&&PH.photo?` · photos ${PH.photo.w}×${PH.photo.h}`:md==='frame'&&st.width?` · frames ${st.width}×${st.height}`:'')
      +(L&&md!=='live'?` · last shot ${(L.total/1000).toFixed(1)} s (phone ${(L.phone/1000).toFixed(1)} s, transfer ${(Math.max(0,L.total-L.phone)/1000).toFixed(1)} s, ${(L.size/1048576).toFixed(1)} MB)`:'');fitCamInfo((PH.label?PH.label+' · ':'')+$('#camInfo').textContent);return}
  $('#camInfo').textContent=ok&&s?`${s.width}×${s.height}${s.frameRate?', '+Math.round(s.frameRate)+' fps':''}`:'not connected';
  fitCamInfo((ok&&track&&track.label?track.label+' · ':'')+$('#camInfo').textContent);
}
if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener)navigator.mediaDevices.addEventListener('devicechange',()=>{listCams()});
video.addEventListener('loadedmetadata',updCam);video.addEventListener('resize',updCam);
$('#camsel').addEventListener('change',e=>{if(e.target.value==='__phone')return;SET.cam=e.target.value;saveSet();restartCam()});
$('#bCamRe').addEventListener('click',restartCam);
$('#bCamList').addEventListener('click',async()=>{$('#dPhone').close();if(PH.connected)return showTab('cam');if(!stream)await restartCam();else{const n=await listCams();toast(`Cameras found: ${n}. Choose one on the Camera tab.`)}showTab('cam')});

const CAMP={exposureMode:'Exposure mode',exposureTime:'Exposure time',exposureCompensation:'Exposure compensation',iso:'ISO',focusMode:'Focus mode',focusDistance:'Focus distance',
  whiteBalanceMode:'White balance mode',colorTemperature:'Colour temperature, K',brightness:'Brightness',contrast:'Contrast',saturation:'Saturation',sharpness:'Sharpness',zoom:'Zoom'};
const LINK={exposureTime:'exposureMode',iso:'exposureMode',focusDistance:'focusMode',colorTemperature:'whiteBalanceMode'};
const MODES={manual:'manual',continuous:'auto',['single-shot']:'single shot',none:'none'};
let camChain=Promise.resolve();
function applyCam(o){if(PH.connected){phoneSend({t:'set',c:o});return}if(!track)return;camChain=camChain.then(()=>track.applyConstraints({advanced:[o]})).catch(e=>toast('Camera rejected the setting: '+e.message))}
const fmtNum=v=>{v=+v;return Math.abs(v)>=100?Math.round(v):+v.toFixed(2)};
function buildCamCtl(){
  const box=$('#camctl');box.textContent='';
  if(!PH.connected&&(!track||!track.getCapabilities)){box.innerHTML='<p class="hint">This browser cannot control camera settings. Use Chrome or Edge.</p>';return}
  const caps=PH.connected?PH.caps:track.getCapabilities(),st=PH.connected?PH.settings:track.getSettings();let any=false;
  let fdone=false,wdone=false;
  for(const k in CAMP){
    if((k==='focusMode'||k==='focusDistance')&&Array.isArray(caps.focusMode)&&caps.focusMode.length){if(!fdone){fdone=true;if(focusBlock(box,caps,st))any=true}continue}
    if((k==='whiteBalanceMode'||k==='colorTemperature')&&Array.isArray(caps.whiteBalanceMode)&&caps.whiteBalanceMode.length){if(!wdone){wdone=true;if(wbBlock(box,caps,st))any=true}continue}
    const c=caps[k];if(c==null)continue;
    const row=document.createElement('label');row.className='cc';const name=document.createElement('span');name.textContent=CAMP[k];row.append(name);
    if(Array.isArray(c)){if(!c.length)continue;
      const sel=document.createElement('select');sel.dataset.k=k;
      c.forEach(m=>{const o=document.createElement('option');o.value=m;o.textContent=MODES[m]||m;sel.append(o)});
      sel.value=st[k]??c[0];sel.addEventListener('change',()=>applyCam({[k]:sel.value}));row.append(sel);
    }else if(typeof c==='object'&&'min' in c&&c.max>c.min){
      const r=document.createElement('input');r.type='range';r.min=c.min;r.max=c.max;r.step=c.step||((c.max-c.min)/200);r.value=st[k]??c.min;
      const out=document.createElement('output');out.textContent=fmtNum(r.value);
      r.addEventListener('input',()=>{out.textContent=fmtNum(r.value);const o={[k]:+r.value};const m=LINK[k];
        if(m&&Array.isArray(caps[m])&&caps[m].includes('manual')){o[m]='manual';const s=box.querySelector(`select[data-k="${m}"]`);if(s)s.value='manual'}applyCam(o)});
      row.append(r,out);
    }else continue;
    any=true;box.append(row);
  }
  if(!any)box.innerHTML='<p class="hint">This camera reports no manual controls.</p>';
}
/* Focus: Auto / Manual / Lock, the distance slider works in Manual only */
const FI={auto:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M1.5 5V1.5H5M11 1.5h3.5V5M14.5 11v3.5H11M5 14.5H1.5V11"/><path d="M5.6 11 8 4.8 10.4 11M6.5 9h3" stroke-width="1.3"/></svg>',
  manual:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M1.5 5V1.5H5M11 1.5h3.5V5M14.5 11v3.5H11M5 14.5H1.5V11"/><circle cx="8" cy="8" r="2.6"/><circle cx="8" cy="8" r=".6" fill="currentColor"/></svg>',
  lock:'<svg viewBox="0 0 16 16" width="14" height="14"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'};
function focusBlock(box,caps,st){if(!Array.isArray(caps.focusMode)||!caps.focusMode.length)return false;
  const man=caps.focusMode.includes('manual'),fd=caps.focusDistance&&typeof caps.focusDistance==='object'&&caps.focusDistance.max>caps.focusDistance.min?caps.focusDistance:null;
  const row=document.createElement('div');row.className='cc focblk';
  row.innerHTML='<span>Focus</span><div class="fseg">'+[['auto','Auto','The camera focuses by itself all the time'],['manual','Manual','Press to set the focus yourself: '+(PH.app&&PH.connected?'click the picture, tap the phone screen or use the slider':'use the slider')+'. Press again to go back to Auto'],['lock','Lock','Keep the focus where it is now: let Auto focus, or set it in Manual, then press Lock. Nothing changes it — not a click, a tap or the slider — until Lock is pressed again']]
    .filter(([k])=>k==='auto'||man).map(([k,t,ti])=>`<button type="button" data-f="${k}" title="${ti}">${FI[k]}<span>${t}</span></button>`).join('')+'</div>';
  if(fd){const r=document.createElement('input');r.type='range';r.id='focDist';r.min=fd.min;r.max=fd.max;r.step=fd.step||((fd.max-fd.min)/200);r.value=st.focusDistance??fd.min;
    const out=document.createElement('output');out.textContent=fmtNum(r.value);r.dataset.k='focusDistance';
    r.addEventListener('input',()=>{out.textContent=fmtNum(r.value);applyCam({focusMode:'manual',focusDistance:+r.value})});row.append(r,out)}
  if(PH.app&&PH.connected){const h=document.createElement('span');h.className='hint fhint';row.append(h)}
  row.querySelectorAll('[data-f]').forEach(b=>b.addEventListener('click',()=>setFocus(b.dataset.f)));
  box.append(row);updFocLock();return true}
const focMode=()=>{const st=PH.connected?PH.settings:(track&&track.getSettings?track.getSettings():{});return st.focusMode==='manual'?(focLocked()?'lock':'manual'):'auto'};
const focLocked=()=>PH.connected?!!PH.settings.focusLock:!!S.focLock;
/* Lock keeps the focus where it is now — after Auto has focused, or where it was set in Manual;
   pressed again, back to the mode it was locked from */
function setFocus(k){const cur=focMode();let m;
  if(k==='lock'){if(cur==='lock')m=S.focFrom==='auto'?'auto':'manual';else{S.focFrom=cur;m='lock'}}
  else{if(cur==='lock')return toast('Focus is locked — press Lock first');m=k==='manual'&&cur==='manual'?'auto':k}
  if(PH.connected){
    if(m==='lock'){PH.settings.focusLock=true;PH.settings.focusMode='manual';phoneSend({t:'focusLock',v:true});updFocLock();return}
    if(cur==='lock'){PH.settings.focusLock=false;phoneSend({t:'focusLock',v:false});if(m==='auto'){PH.settings.focusMode='continuous';applyCam({focusMode:'continuous'})}updFocLock();return}
    PH.settings.focusLock=false;PH.settings.focusMode=m==='auto'?'continuous':'manual';applyCam({focusMode:PH.settings.focusMode});updFocLock();return}
  if(m==='lock'){S.focLock=true;if(cur==='auto'){const d=track&&track.getSettings?track.getSettings().focusDistance:null;applyCam({focusMode:'manual',...(d!=null?{focusDistance:d}:{})});camChain.then(()=>updFocLock())}else updFocLock();return}
  S.focLock=false;if(cur==='lock'&&m==='manual'){updFocLock();return}applyCam({focusMode:m==='auto'?'continuous':'manual'});camChain.then(()=>updFocLock())}
function updFocLock(){updWB();const row=document.querySelector('#camctl .focblk:not(.wbblk)');if(!row)return;const m=focMode();
  row.querySelectorAll('[data-f]').forEach(b=>{const f=b.dataset.f;b.classList.toggle('on',f===m||(m==='lock'&&f===(S.focFrom==='auto'?'auto':'manual')));b.disabled=f!=='lock'&&m==='lock'});
  const r=row.querySelector('#focDist');if(r){r.disabled=m!=='manual';const v=(PH.connected?PH.settings:{}).focusDistance;if(v!=null&&document.activeElement!==r){r.value=v;r.nextElementSibling.textContent=fmtNum(v)}}
  const h=row.querySelector('.fhint');if(h)h.textContent=m==='auto'?'The phone focuses by itself. Press Lock to keep this focus, or Manual to choose the point yourself':m==='manual'?'Click the picture or tap the phone screen to focus there; press Manual again for Auto':'Locked: clicks, taps and the slider do not change the focus. Press Lock to unlock'}
/* ---------- White balance: Auto / Manual (kelvin slider) / Pick (eyedropper) / Lock, and light presets ----------
   Lock holds whichever of them is on; while it is on, the others and the slider wait.
   Pick: click something white or light grey. A phone app that allows colour gains sets them itself;
   any other camera locks its own balance and Cranimator corrects the colours of the picture and of every shot. */
const WBI={auto:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="6.3"/><path d="M5.7 11 8 5l2.3 6M6.5 9.2h3" stroke-width="1.3"/></svg>',
  lock:FI.lock,
  manual:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2.5 5h11M2.5 11h11"/><circle cx="6" cy="5" r="1.7" fill="currentColor"/><circle cx="10.5" cy="11" r="1.7" fill="currentColor"/></svg>',
  pick:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="m9.2 4.3 2.5 2.5M2.5 13.5l1-3 6-6 2.5 2.5-6 6z"/><path d="M10.4 3.1a1.8 1.8 0 0 1 2.5 2.5l-1.2 1.2-2.5-2.5z" fill="currentColor"/></svg>'};
const WB_PRESETS={daylight:'Daylight',cloudy:'Cloudy',shade:'Shade',incandescent:'Incandescent (warm lamp)',fluorescent:'Fluorescent','warm-fluorescent':'Warm fluorescent',twilight:'Twilight'};
document.body.insertAdjacentHTML('beforeend','<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="wbFix" color-interpolation-filters="linearRGB"><feColorMatrix id="wbFixM" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/></filter></svg>');
const wbFixOn=()=>!!(SET.wbFix&&SET.wbFix.cam===camKey());
function wbFixApply(){const f=SET.wbFix;$('#wbFixM').setAttribute('values',f?`${f.r} 0 0 0 0 0 1 0 0 0 0 0 ${f.b} 0 0 0 0 0 1 0`:'1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0')}
wbFixApply();
function wbBlock(box,caps,st){
  const man=caps.whiteBalanceMode.includes('manual'),ct=caps.colorTemperature&&typeof caps.colorTemperature==='object'&&caps.colorTemperature.max>caps.colorTemperature.min?caps.colorTemperature:null;
  const pre=PH.connected&&PH.app&&Array.isArray(caps.wbPresets)?caps.wbPresets.filter(k=>WB_PRESETS[k]):[];
  const row=document.createElement('div');row.className='cc focblk wbblk';
  row.innerHTML='<span>White balance</span><div class="fseg">'+[['auto','Auto','The camera adjusts the colours to the light by itself — they can drift from frame to frame'],['manual','Manual','Set the colour temperature with the slider'],['pick','Pick','Click something white or light grey in the picture: the colours are set so it becomes neutral, and stay so'],['lock','Lock','Keep the colours exactly as they are now (Auto, Manual or Pick). While Lock is on, the others wait until Lock is pressed again']]
    .filter(([k])=>(k!=='lock'||man)&&(k!=='manual'||ct)).map(([k,t,ti])=>`<button type="button" data-w="${k}" title="${ti}">${WBI[k]}<span>${t}</span></button>`).join('')+'</div>';
  if(pre.length){const sel=document.createElement('select');sel.id='wbPre';sel.innerHTML='<option value="">Light source…</option>'+pre.map(k=>`<option value="${k}">${WB_PRESETS[k]}</option>`).join('');
    sel.title='Set the colours for this kind of light';sel.addEventListener('change',()=>{if(sel.value)setWB('preset',sel.value)});row.append(sel)}
  if(ct){const r=document.createElement('input');r.type='range';r.id='wbK';r.min=ct.min;r.max=ct.max;r.step=ct.step||50;r.value=st.colorTemperature??5000;
    const out=document.createElement('output');out.textContent=fmtNum(r.value)+' K';r.title='Colour temperature of the light, in kelvin (press Manual first)';
    r.addEventListener('input',()=>{out.textContent=fmtNum(r.value)+' K';if(wbMode()==='manual'&&!wbLocked())applyCam({whiteBalanceMode:'manual',colorTemperature:+r.value})});row.append(r,out)}
  const h=document.createElement('span');h.className='hint fhint';row.append(h);
  row.querySelectorAll('[data-w]').forEach(b=>b.addEventListener('click',()=>setWB(b.dataset.w)));
  box.append(row);updWB();return true}
function wbMode(){if(wbFixOn())return'pick';if(S.wbMan&&S.wbMan===camKey())return'manual';
  if(PH.connected){const st=PH.settings;return st.wb||(st.whiteBalanceMode==='manual'?'lock':'auto')}
  const st=track&&track.getSettings?track.getSettings():{};return st.whiteBalanceMode==='manual'?'lock':'auto'}
function wbArm(on){S.wbPick=on;$('#stage').classList.toggle('pick',on||S.picking);if(on)toast('Click something white or light grey in the picture');updWB()}
const wbLocked=()=>wbMode()==='lock'||!!S.wbHold;
function setWB(k,preset){
  if(k==='lock'){if(wbLocked()){S.wbHold=false;if(wbMode()==='lock'){wbSend('auto')}else updWB()}else{wbArm(false);if(wbMode()==='auto')wbSend('lock');else{S.wbHold=true;updWB()}}return}
  if(wbLocked()){toast('White balance is locked — press Lock first');updWB();return}
  if(k==='pick'){wbArm(!S.wbPick);return}
  /* Manual: the slider sets the colour temperature; pressed again, back to Auto */
  if(k==='manual'){if(wbMode()==='manual'){wbSend('auto');return}wbArm(false);if(SET.wbFix){SET.wbFix=null;saveSet();wbFixApply()}
    const r=document.querySelector('#wbK');S.wbMan=camKey();if(PH.connected&&PH.app){PH.settings.wb='manual';PH.settings.wbPreset=''}
    applyCam({whiteBalanceMode:'manual',colorTemperature:r?+r.value:5000});if(PH.connected)PH.settings.whiteBalanceMode='manual';updWB();return}
  wbSend(k,preset)}
function wbSend(k,preset){
  wbArm(false);S.wbMan=null;if(SET.wbFix){SET.wbFix=null;saveSet();wbFixApply()}
  if(PH.connected&&PH.app){PH.settings.wb=k;PH.settings.wbPreset=preset||'';PH.settings.whiteBalanceMode=k==='auto'?'continuous':'manual';phoneSend({t:'wb',mode:k,preset:preset||''});updWB();return}
  applyCam({whiteBalanceMode:k==='auto'?'continuous':'manual'});if(PH.connected){PH.settings.whiteBalanceMode=k==='auto'?'continuous':'manual';updWB()}else camChain.then(()=>updWB())}
function wbPickAt(p){wbArm(false);S.wbMan=null;
  const vw=video.videoWidth,vh=video.videoHeight;if(!vw)return;const c=document.createElement('canvas');c.width=c.height=9;const g=c.getContext('2d',{willReadFrequently:true});
  g.drawImage(video,Math.round(p.u*vw)-4,Math.round(p.v*vh)-4,9,9,0,0,9,9);const d=g.getImageData(0,0,9,9).data;let r=0,gg=0,b=0,n=0,hi=0;
  for(let i=0;i<d.length;i+=4){r+=d[i];gg+=d[i+1];b+=d[i+2];n++;hi=Math.max(hi,d[i],d[i+1],d[i+2])}r/=n;gg/=n;b/=n;
  if(hi>=252)return toast('That spot is too bright (pure white) — pick a light grey or a less lit part',5000);
  if(Math.min(r,gg,b)<14)return toast('That spot is too dark — pick something white or light grey',5000);
  const lin=x=>Math.pow(x/255,2.2),fr=clamp(lin(gg)/lin(r),.25,4),fb=clamp(lin(gg)/lin(b),.25,4);
  S.focusAt={x:p.mx,y:p.my,t:performance.now(),ok:true};
  if(PH.connected&&PH.app&&PH.caps.wbGains){if(SET.wbFix){SET.wbFix=null;saveSet();wbFixApply()}phoneSend({t:'wbPick',fr,fb});PH.settings.wb='pick';updWB();toast('White balance set on the phone from the picked point');return}
  /* this camera cannot take colour gains: keep its own balance still and correct the picture here */
  if(PH.connected&&PH.app){if(PH.settings.whiteBalanceMode!=='manual')phoneSend({t:'wb',mode:'lock',preset:''});PH.settings.wb='lock';PH.settings.whiteBalanceMode='manual'}
  else if(!wbFixOn()){const caps=PH.connected?PH.caps:track&&track.getCapabilities?track.getCapabilities():{};if(Array.isArray(caps.whiteBalanceMode)&&caps.whiteBalanceMode.includes('manual'))applyCam({whiteBalanceMode:'manual'})}
  /* the picked colour is measured on the camera picture before any correction, so a new pick replaces the old one */
  SET.wbFix={r:fr,b:fb,cam:camKey()};saveSet();wbFixApply();updWB();toast('White balance set from the picked point (corrected in Cranimator)')}
function updWB(){const row=document.querySelector('#camctl .wbblk');if(!row)return;const m=wbMode();
  const L=wbLocked();
  row.querySelectorAll('[data-w]').forEach(b=>{const w=b.dataset.w;b.classList.toggle('on',w==='lock'?L:w==='pick'?(S.wbPick||m==='pick'):w===m&&!L);b.disabled=w!=='lock'&&L});
  const sel=row.querySelector('#wbPre');if(sel){sel.value=m==='preset'?(PH.settings.wbPreset||''):'';sel.classList.toggle('on',m==='preset');sel.disabled=L}
  const k=row.querySelector('#wbK');if(k)k.disabled=L||m!=='manual';
  const h=row.querySelector('.fhint');if(h)h.textContent=L?'Locked: the colours stay exactly as they are'+(m==='pick'?' (set from the picked point)':m==='preset'?' ('+(WB_PRESETS[PH.settings.wbPreset]||'light source')+')':'')+'. Press Lock to unlock':S.wbPick?'Click something white or light grey in the picture (press Pick again to cancel)':
    m==='auto'?'The camera follows the light by itself — colours can drift between frames. For animation use Lock, Manual, Pick or a light source':
    m==='manual'?'Set the colour temperature with the slider, then press Lock':
    m==='preset'?'Set for: '+(WB_PRESETS[PH.settings.wbPreset]||'the chosen light'):
    'Set from the picked point'+(wbFixOn()?' — corrected in Cranimator, on the picture and on every shot':' — on the phone')}
/* click on the live picture of the app camera: focus there */
/* a point of the view → the same point of the camera picture (0..1), with rotation and mirroring undone */
function viewToCam(e){const st=$('#stage'),br=st.getBoundingClientRect(),d=devicePixelRatio||1,mx=(e.clientX-br.left)*d,my=(e.clientY-br.top)*d;
  const {w,h}=camDims();if(!w||!viewRect)return null;const R=viewRect,k=Math.min(R.w/w,R.h/h),dw=w*k,dh=h*k;let sx=mx-(R.x+R.w/2),sy=my-(R.y+R.h/2);
  if(Math.abs(sx)>dw/2||Math.abs(sy)>dh/2)return null;
  if(SET.mirror)sx=-sx;if(SET.flipV)sy=-sy;const q=turnQ(),t=-q*Math.PI/2,c=Math.round(Math.cos(t)),s=Math.round(Math.sin(t)),vx=sx*c-sy*s,vy=sx*s+sy*c,a=q%2?dh:dw,b=q%2?dw:dh;
  return{u:clamp(.5+vx/a,0,1),v:clamp(.5+vy/b,0,1),mx,my}}
function viewClick(e){if(!SC||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  if(drawTool||S.refMove||S.markTool||S.picking||S.zoom>1||P.playing||!lastView||lastView.type!=='live'||!camReady())return;
  if(S.wbPick){const p=viewToCam(e);if(p)wbPickAt(p);return}
  if(!PH.connected||!PH.app)return;const m=focMode();if(m==='auto')return;/* Auto: clicks never touch the focus */
  if(m==='lock')return toast('Focus is locked — press Lock again to change it');
  const p=viewToCam(e);if(!p)return;phoneSend({t:'focus',x:p.u,y:p.v});S.focusAt={x:p.mx,y:p.my,t:performance.now()}}
function drawFocusRing(){const f=S.focusAt;if(!f)return;const a=(performance.now()-f.t)/1000;if(a>1.2){S.focusAt=null;return}
  const d=devicePixelRatio||1,r=(28-Math.min(a,.25)*24)*d;vx.save();vx.globalAlpha=a<.9?1:Math.max(0,(1.2-a)/.3);vx.strokeStyle=f.ok===false?'#ff453a':f.ok?'#30d158':'#ffd60a';vx.lineWidth=2*d;
  vx.strokeRect(f.x-r,f.y-r,2*r,2*r);vx.restore()}
$('#bCamLock').addEventListener('click',()=>{
  if(!PH.connected&&(!track||!track.getCapabilities))return toast('No camera with manual controls');
  const caps=PH.connected?PH.caps:track.getCapabilities(),o={};
  for(const m of ['exposureMode','focusMode','whiteBalanceMode'])if(Array.isArray(caps[m])&&caps[m].includes('manual'))o[m]='manual';
  if(!Object.keys(o).length)return toast('This camera has no manual mode');
  applyCam(o);if(PH.connected){toast('Exposure, focus and white balance locked on the phone');return}camChain.then(()=>{buildCamCtl();toast('Exposure, focus and white balance locked')});
});
$('#bCamLock').insertAdjacentHTML('afterend','<button id="bCamReset" title="Back to automatic exposure, focus and white balance and the camera’s own picture settings">Reset to defaults</button>');
$('#bCamReset').addEventListener('click',()=>{
  if(PH.connected){phoneSend({t:'reset'});toast('Phone camera set back to automatic');return}
  if(!track||!track.getCapabilities)return toast('No camera with manual controls');
  const caps=PH.connected?PH.caps:track.getCapabilities(),d=camDefs[camKey()]||{},o=[];
  for(const m of ['exposureMode','focusMode','whiteBalanceMode'])if(Array.isArray(caps[m])){const a=caps[m].includes('continuous')?'continuous':caps[m].find(x=>x!=='manual'&&x!=='none');if(a)o.push({[m]:a})}
  const ec=caps.exposureCompensation;if(ec&&ec.min<=0&&ec.max>=0)o.push({exposureCompensation:0});
  for(const k of ['brightness','contrast','saturation','sharpness'])if(caps[k]&&d[k]!=null)o.push({[k]:d[k]});
  if(caps.zoom&&caps.zoom.max>caps.zoom.min)o.push({zoom:d.zoom??caps.zoom.min});
  if(!o.length)return toast('This camera has nothing to reset');
  o.forEach(applyCam);
  if(PH.connected){toast('Phone camera set back to automatic');return}camChain.then(()=>{buildCamCtl();toast('Camera set back to automatic')});
});


/* Tools → Camera: the line about the camera stands under the buttons on one line. When it does not fit,
   it hides and an (i) next to the buttons holds it as a tooltip, so it never stands as a tall column. */
function fitCamInfo(full){const el=$('#camInfo'),ic=$('#camInfoI');if(full!==undefined)el.dataset.full=full;full=el.dataset.full||el.textContent;
  el.title=full;el.hidden=false;const over=el.textContent&&el.scrollWidth>el.clientWidth+1&&el.clientWidth>0;
  el.hidden=!!over;ic.hidden=!over;ic.dataset.tip=esc(full);ic.setAttribute('aria-label',full)}
try{new ResizeObserver(()=>fitCamInfo()).observe($('#p-cam'))}catch(e){}
