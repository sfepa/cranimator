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
function updCam(){
  updResLists();const ok=!!stream;
  $('#nocam').classList.toggle('hide',ok);
  const s=track&&track.getSettings();
  if(PH.connected){const cs=$('#camsel');let po=cs.querySelector('option[value="__phone"]');if(!po){po=document.createElement('option');po.value='__phone';cs.prepend(po)}po.textContent='Phone: '+(PH.label||'phone');cs.value='__phone';
    const md=phoneShot(),st=PH.settings||{},L=PH.last;
    $('#camInfo').textContent=`${PH.label||'Phone'} · live ${video.videoWidth||'?'}×${video.videoHeight||'?'}`+(md==='photo'&&PH.photo?` · photos ${PH.photo.w}×${PH.photo.h}`:md==='frame'&&st.width?` · frames ${st.width}×${st.height}`:'')
      +(L&&md!=='live'?` · last shot ${(L.total/1000).toFixed(1)} s (phone ${(L.phone/1000).toFixed(1)} s, transfer ${(Math.max(0,L.total-L.phone)/1000).toFixed(1)} s, ${(L.size/1048576).toFixed(1)} MB)`:'');$('#camInfo').title=$('#camInfo').textContent;return}
  $('#camInfo').textContent=ok&&s?`${track.label?track.label+' · ':''}${s.width}×${s.height}${s.frameRate?', '+Math.round(s.frameRate)+' fps':''}`:'not connected';
  $('#camInfo').title=$('#camInfo').textContent;
}
if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener)navigator.mediaDevices.addEventListener('devicechange',()=>{listCams()});
video.addEventListener('loadedmetadata',updCam);video.addEventListener('resize',updCam);
$('#camsel').addEventListener('change',e=>{if(e.target.value==='__phone')return;SET.cam=e.target.value;saveSet();restartCam()});
$('#bCamStart').addEventListener('click',restartCam);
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
  let fdone=false;
  for(const k in CAMP){
    if((k==='focusMode'||k==='focusDistance')&&Array.isArray(caps.focusMode)&&caps.focusMode.length){if(!fdone){fdone=true;if(focusBlock(box,caps,st))any=true}continue}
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
  row.innerHTML='<span>Focus</span><div class="fseg">'+[['auto','Auto','The camera focuses by itself all the time'],['manual','Manual','The focus stays where you put it: '+(PH.app&&PH.connected?'click the picture or tap the phone screen, or use the slider':'use the slider')],['lock','Lock','Nothing changes the focus — not a click, a tap or the slider — until you choose Auto or Manual']]
    .filter(([k])=>k==='auto'||man).map(([k,t,ti])=>`<button type="button" data-f="${k}" title="${ti}">${FI[k]}<span>${t}</span></button>`).join('')+'</div>';
  if(fd){const r=document.createElement('input');r.type='range';r.id='focDist';r.min=fd.min;r.max=fd.max;r.step=fd.step||((fd.max-fd.min)/200);r.value=st.focusDistance??fd.min;
    const out=document.createElement('output');out.textContent=fmtNum(r.value);r.dataset.k='focusDistance';
    r.addEventListener('input',()=>{out.textContent=fmtNum(r.value);applyCam({focusMode:'manual',focusDistance:+r.value})});row.append(r,out)}
  if(PH.app&&PH.connected){const h=document.createElement('span');h.className='hint fhint';row.append(h)}
  row.querySelectorAll('[data-f]').forEach(b=>b.addEventListener('click',()=>setFocus(b.dataset.f)));
  box.append(row);updFocLock();return true}
const focMode=()=>{const st=PH.connected?PH.settings:(track&&track.getSettings?track.getSettings():{});return st.focusMode==='manual'?(focLocked()?'lock':'manual'):'auto'};
const focLocked=()=>PH.connected?!!PH.settings.focusLock:!!S.focLock;
function setFocus(m){
  if(PH.connected){if(m==='lock'){PH.settings.focusMode='manual';PH.settings.focusLock=true;phoneSend({t:'focusLock',v:true})}
    else{PH.settings.focusLock=false;PH.settings.focusMode=m==='auto'?'continuous':'manual';phoneSend({t:'focusLock',v:false});applyCam({focusMode:PH.settings.focusMode})}updFocLock();return}
  S.focLock=m==='lock';applyCam({focusMode:m==='auto'?'continuous':'manual'});camChain.then(()=>updFocLock())}
function updFocLock(){const row=document.querySelector('#camctl .focblk');if(!row)return;const m=focMode();
  row.querySelectorAll('[data-f]').forEach(b=>b.classList.toggle('on',b.dataset.f===m||(m==='lock'&&b.dataset.f==='manual')));
  const r=row.querySelector('#focDist');if(r){r.disabled=m!=='manual';const v=(PH.connected?PH.settings:{}).focusDistance;if(v!=null&&document.activeElement!==r){r.value=v;r.nextElementSibling.textContent=fmtNum(v)}}
  const h=row.querySelector('.fhint');if(h)h.textContent=m==='auto'?'Click the picture or tap the phone screen to focus on a point (this switches to Manual)':m==='manual'?'Click the picture or tap the phone screen to focus there':'Locked: clicks and taps do not change the focus'}
/* click on the live picture of the app camera: focus there */
function focusClick(e){if(!PH.connected||!PH.app||!SC||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  if(drawTool||S.refMove||S.markTool||S.picking||S.zoom>1||P.playing||!lastView||lastView.type!=='live'||!viewRect||!camReady())return;
  if(PH.settings.focusLock)return toast('Focus is locked — choose Manual or Auto on the Camera tab to change it');
  const st=$('#stage'),br=st.getBoundingClientRect(),d=devicePixelRatio||1,mx=(e.clientX-br.left)*d,my=(e.clientY-br.top)*d;
  const {w,h}=camDims();if(!w)return;const R=viewRect,k=Math.min(R.w/w,R.h/h),dw=w*k,dh=h*k;let sx=mx-(R.x+R.w/2),sy=my-(R.y+R.h/2);
  if(Math.abs(sx)>dw/2||Math.abs(sy)>dh/2)return;
  if(SET.mirror)sx=-sx;if(SET.flipV)sy=-sy;const q=turnQ(),t=-q*Math.PI/2,c=Math.round(Math.cos(t)),s=Math.round(Math.sin(t)),vx=sx*c-sy*s,vy=sx*s+sy*c,a=q%2?dh:dw,b=q%2?dw:dh;
  phoneSend({t:'focus',x:clamp(.5+vx/a,0,1),y:clamp(.5+vy/b,0,1)});S.focusAt={x:mx,y:my,t:performance.now()}}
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

