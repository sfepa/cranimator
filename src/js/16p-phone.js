/* ---------- phone as a camera: browser page on the phone, WebRTC link, full photos on Capture ---------- */
const SIG_DEFAULT='wss://0.peerjs.com/peerjs',PHONE_DEFAULT='https://cranimator-camera.netlify.app/';
const phoneBase=()=>(SET.phoneUrl||'').trim()||PHONE_DEFAULT;
const PH={sig:null,pc:null,dc:null,id:null,connected:false,info:null,caps:{},settings:{},photo:null,label:'',waiters:new Map(),rx:null,pendingIce:[],retry:1000,dropT:null,lost:false};
class Signal{
  constructor(url,id,onmsg){this.url=url;this.id=id;this.onmsg=onmsg;this.onlost=null;this.closed=false}
  open(){return new Promise((res,rej)=>{
    const tok=Math.random().toString(36).slice(2);let ws;
    try{ws=new WebSocket(`${this.url}?key=peerjs&id=${encodeURIComponent(this.id)}&token=${tok}&version=1.5.4`)}catch(e){return rej(e)}
    this.ws=ws;let opened=false;
    ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}
      if(m.type==='OPEN'){opened=true;res()}else if(m.type==='ID-TAKEN'||m.type==='ERROR'||m.type==='INVALID-KEY')rej(new Error(m.payload&&m.payload.msg||m.type));else this.onmsg(m)};
    ws.onerror=()=>{if(!opened)rej(new Error('cannot reach the connection server'))};
    ws.onclose=()=>{clearInterval(this.hb);if(!opened)rej(new Error('connection server closed'));else if(!this.closed&&this.onlost)this.onlost()};
    this.hb=setInterval(()=>{if(ws.readyState===1)ws.send('{"type":"HEARTBEAT"}')},5000)})}
  send(type,dst,payload){if(this.ws&&this.ws.readyState===1)this.ws.send(JSON.stringify({type,dst,payload}))}
  close(){this.closed=true;clearInterval(this.hb);try{this.ws.close()}catch(e){}}
}
const sigUrl=()=>(SET.sigUrl||'').trim()||SIG_DEFAULT;
const newHostId=()=>'hf-'+Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
function phoneLink(){const base=phoneBase();if(!SET.phoneHost)return'';
  return base+(base.includes('#')?'&':'#')+'h='+SET.phoneHost+((SET.sigUrl||'').trim()?'&s='+encodeURIComponent(SET.sigUrl.trim()):'')}
function phoneStatus(t,cls){if(PH.app||PH.appWant){t='Not in use: the app is connected.';cls=''}const el=$('#phStat');if(el){el.textContent=t;el.className='hint'+(cls?' '+cls:'')}}
function drawPhoneQR(){const box=$('#phQR');box.textContent='';const link=phoneLink();$('#phLink').textContent=link;$('#phLink').href=link||'#';
  if(!link){box.innerHTML='<p class="hint">Enter the address of the phone page in Connection settings below.</p>';return}
  try{const c=QR.canvas(link,5);c.style.width=c.style.height='150px';c.style.imageRendering='pixelated';box.append(c)}catch(e){box.textContent=e.message}}
/* listen for the phone all the time (same code every time), so the phone can come back by itself */
function phoneListen(){
  if(PH.sig)return;
  if(!SET.phoneHost){SET.phoneHost=newHostId();saveSet()}
  PH.id=SET.phoneHost;const sig=new Signal(sigUrl(),PH.id,onSignal);PH.sig=sig;
  const again=()=>{if(PH.sig!==sig)return;PH.sig=null;const d=PH.retry;PH.retry=Math.min(PH.retry*2,30000);setTimeout(phoneListen,d)};
  sig.onlost=again;
  if(!PH.connected)phoneStatus('Connecting to the pairing server…');
  sig.open().then(()=>{if(PH.sig!==sig)return;PH.retry=1000;if(!PH.connected)phoneStatus(PH.lost?'Waiting for the phone to come back… (keep the phone page open)':'Scan the code with the phone camera, then tap “Connect” on the phone.')})
    .catch(e=>{if(PH.sig!==sig)return;if(!PH.connected)phoneStatus('Pairing server unavailable: '+e.message+'. Trying again…','bad');again()});
}
function phoneWait(){if(!SET.phoneHost){SET.phoneHost=newHostId();saveSet()}drawPhoneQR();
  if(PH.connected)phoneStatus(`Connected: ${PH.label}`,'ok');
  phoneListen();
}
function phoneReset(){if(PH.sig)PH.sig.close();PH.sig=null;PH.id=null;PH.retry=1000}
function phoneDropPc(){if(PH.app){const a=PH.app;PH.app=null;a.dc.readyState='closed';try{a.ws.close()}catch(e){}}const old=PH.pc;PH.pc=null;if(PH.dc){PH.dc.onclose=null;PH.dc.onmessage=null}PH.dc=null;clearTimeout(PH.dropT);if(old)try{old.close()}catch(e){}}
async function onSignal(m){
  const p=m.payload||{};
  if(m.type==='OFFER'){
    phoneDropPc();
    const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});PH.pc=pc;PH.peer=m.src;PH.pendingIce=[];
    pc.onicecandidate=e=>{if(e.candidate)PH.sig&&PH.sig.send('CANDIDATE',PH.peer,{candidate:e.candidate,type:'media',connectionId:p.connectionId})};
    pc.ontrack=e=>{if(PH.pc===pc)phoneTrack(e.streams[0]||new MediaStream([e.track]),e.track)};
    pc.ondatachannel=e=>{if(PH.pc===pc)phoneChannel(e.channel)};
    pc.onconnectionstatechange=()=>{if(PH.pc!==pc)return;const s=pc.connectionState;
      if(s==='connected'){clearTimeout(PH.dropT);phoneStatus(`Connected: ${PH.label||'phone'}`,'ok')}
      else if(s==='disconnected'){clearTimeout(PH.dropT);PH.dropT=setTimeout(()=>{if(PH.pc===pc&&pc.connectionState!=='connected')phoneLost('disconnected')},5000)}
      else if(s==='failed'||s==='closed')phoneLost(s)};
    try{await pc.setRemoteDescription(p.sdp);for(const c of PH.pendingIce)await pc.addIceCandidate(c).catch(()=>{});PH.pendingIce=[];
      const ans=await pc.createAnswer();await pc.setLocalDescription(ans);PH.sig&&PH.sig.send('ANSWER',m.src,{sdp:pc.localDescription,type:'media',connectionId:p.connectionId});
      if(!PH.connected)phoneStatus('Phone found — connecting…')}catch(e){phoneStatus('Could not connect: '+e.message,'bad')}
  }else if(m.type==='CANDIDATE'&&p.candidate){if(PH.pc&&PH.pc.remoteDescription)PH.pc.addIceCandidate(p.candidate).catch(()=>{});else PH.pendingIce.push(p.candidate)}
}
function phoneTrack(ms,tr){
  if(stream&&!PH.connected)stopCam();
  stream=ms;track=tr;video.srcObject=ms;video.play().catch(()=>{});
  const back=PH.lost;PH.connected=true;PH.lost=false;OV.sig='';OV.onion='';OV.op=null;PH.lastShotId=null;
  tr.addEventListener('ended',()=>{if(track===tr)phoneLost('ended')});
  setTimeout(()=>{updCam();buildCamCtl()},300);toast(back?'Phone reconnected':'Phone connected as the camera');
  if($('#dPhone').open)setTimeout(()=>{if(PH.connected)$('#dPhone').close()},1500);
}
function phoneLost(why){{const po=$('#camsel option[value="__phone"]');if(po)po.remove()}
  if(!PH.connected&&!PH.pc)return;const was=PH.connected;PH.connected=false;PH.batt=null;
  phoneDropPc();
  for(const [,w] of PH.waiters)w.rej(new Error('phone disconnected'));PH.waiters.clear();
  if(stream&&video.srcObject===stream){stream=null;track=null;video.srcObject=null}
  PH.lost=was&&why!=='user';
  updCam();buildCamCtl();
  if(PH.lost){toast(PH.app||PH.appWant?'Phone connection lost — reconnecting…':'Phone connection lost — it will come back by itself while the phone page stays open',6000);phoneStatus('Waiting for the phone to come back… (keep the phone page open)');phoneListen()}
}
function phoneChannel(dc){
  PH.dc=dc;dc.binaryType='arraybuffer';
  dc.onmessage=e=>{
    if(typeof e.data!=='string'){if(PH.rx){PH.rx.parts.push(e.data);PH.rx.got+=e.data.byteLength}return}
    let m;try{m=JSON.parse(e.data)}catch(x){return}
    if(m.t==='hello'&&PH.app&&m.dev&&SET.appDev&&m.dev!==SET.appDev&&PH.app.devOk!==m.dev){appWrongPhone(m);return}
    if(m.t==='hello'&&PH.app&&m.dev&&SET.appDev!==m.dev){SET.appDev=m.dev;SET.appDevName=m.label||'';saveSet()}
    if(m.t==='hello'){PH.label=m.label||'Phone';PH.caps=m.caps||{};PH.settings=m.settings||{};PH.photo=m.photo||null;PH.photoMax=m.photoMax||null;PH.photoSrc=m.photoSrc||'photo';
      keepCamDefs(camKey(),PH.settings||{});
      updCam();buildCamCtl();phoneStatus(`Connected: ${PH.label}`,'ok');
      {const nt=protoNote(m);PH.protoNote=nt;if(nt){if(PH.app)PH.app.note=nt;toast(nt,8000)}}
      const [w,h]=SET.res.split('x').map(Number);phoneSend({t:'photoRes',w,h});if(PH.app)phoneSend({t:'quality',v:appQuality()});if(phoneShot()==='frame')phoneSend({t:'hires',on:true});else if(m.photoSrc==='video'||phoneShot()==='live')phoneSend({t:'res',w,h})}
    else if(m.t==='settings'){PH.settings=m.settings||PH.settings;if(m.err)toast('Phone rejected the setting: '+m.err);syncPhoneCtl();updFocLock();updCam()}
    else if(m.t==='focused'){if(S.focusAt)S.focusAt.ok=!!m.ok}
    else if(m.t==='battery'){PH.batt={v:+m.v,ch:!!m.ch}}
    else if(m.t==='photo'){PH.rx={id:m.id,size:m.size,mime:m.mime,parts:[],got:0,ms:m.ms||0};const w=PH.waiters.get(m.id);if(w&&w.taken)w.taken()}
    else if(m.t==='photo-end'){const rx=PH.rx;PH.rx=null;const w=PH.waiters.get(m.id);if(!w)return;PH.waiters.delete(m.id);
      if(!rx||rx.id!==m.id||rx.got!==rx.size)w.rej(new Error('photo arrived incomplete'));else{PH.last={total:performance.now()-w.t0,phone:rx.ms,size:rx.size};w.res(new Blob(rx.parts,{type:rx.mime||'image/jpeg'}));setTimeout(updCam,50)}}
    else if(m.t==='photo-error'){const w=PH.waiters.get(m.id);if(w){PH.waiters.delete(m.id);w.rej(new Error(m.msg||'the phone could not take the photo'))}}
    else if(m.t==='taken'){const w=PH.waiters.get(m.id);if(w&&w.taken)w.taken()}
    else if(m.t==='capture'){if(!capturing)capture()}
  };
  dc.onclose=()=>{if(PH.dc===dc)phoneLost('closed')};
}
function phoneSend(o){if(PH.dc&&PH.dc.readyState==='open')PH.dc.send(JSON.stringify(o))}
/* one shot: taken = the phone has taken the photo (its header arrives); done = the whole photo is here */
function phoneShoot(){let tk;const taken=new Promise(r=>tk=r);const done=new Promise((res,rej)=>{
  if(!PH.dc||PH.dc.readyState!=='open'){tk();return rej(new Error('phone not connected'))}
  const id=Math.random().toString(36).slice(2);const t=setTimeout(()=>{if(PH.waiters.delete(id)){tk();rej(new Error('the phone did not answer in time'))}},30000);
  PH.waiters.set(id,{t0:performance.now(),taken:tk,res:b=>{clearTimeout(t);tk();res(b)},rej:e=>{clearTimeout(t);tk();rej(e)}});phoneSend({t:'shoot',id,src:phoneShot()})});
  done.taken=taken;return done}
function syncPhoneCtl(){const box=$('#camctl');if(!box||!PH.connected)return;
  box.querySelectorAll('[data-k]').forEach(el=>{const v=PH.settings[el.dataset.k];if(v==null||document.activeElement===el)return;el.value=v;const o=el.parentElement.querySelector('output');if(o)o.textContent=fmtNum(v)})}
/* dialog */
$('#phUrl').addEventListener('change',e=>{SET.phoneUrl=e.target.value.trim();saveSet();phoneReset();phoneWait()});
$('#phSig').addEventListener('change',e=>{SET.sigUrl=e.target.value.trim();saveSet();phoneReset();phoneWait()});
$('#phNew').addEventListener('click',()=>{if(PH.app)return toast('The app is connected: the code is for the browser page');if(PH.connected){phoneSend({t:'bye'});phoneLost('user')}SET.phoneHost=newHostId();saveSet();phoneReset();phoneWait();toast('New code: the old link no longer works')});
$('#phOff').addEventListener('click',()=>{if(!PH.app&&(PH.connected||PH.pc)){phoneSend({t:'bye'});phoneLost('user')}PH.lost=false;phoneWait()});
$('#phCopy').addEventListener('click',async()=>{const l=phoneLink();if(!l)return;try{await navigator.clipboard.writeText(l);toast('Link copied')}catch(e){toast(l,8000)}});
$('#phUrl').placeholder=PHONE_DEFAULT+' (default)';
const phoneShot=()=>PH.app?(SET.appShot==='live'?'live':'photo'):SET.phonePhoto===false?'live':SET.phoneFrame?'frame':'photo';
const appQuality=()=>SET.appShot==='std'?'std':'best';
/* webcam section of the Camera dialog */
async function dcFill(){const sel=$('#dcCam');sel.textContent='';let ds=[];try{ds=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput')}catch(e){}
  ds.forEach((d,i)=>{const o=document.createElement('option');o.value=d.deviceId;o.textContent=d.label||('Camera '+(i+1));sel.append(o)});
  if(!ds.length){const o=document.createElement('option');o.textContent='No camera found';o.disabled=true;sel.append(o)}
  const cur=track&&!PH.connected&&track.getSettings?track.getSettings().deviceId:'';if(cur||SET.cam)sel.value=cur||SET.cam;
  $('#dcStat').textContent=stream&&!PH.connected?'Connected: '+(track&&track.label||'camera'):'The browser asks once for permission to use the camera.';$('#dcStat').className='hint'+(stream&&!PH.connected?' ok':'')}
$('#dcGo').addEventListener('click',async()=>{const v=$('#dcCam').value;if(PH.app||PH.appWant)appStop();if(v&&!$('#dcCam').selectedOptions[0].disabled){SET.cam=v;saveSet()}
  $('#dcStat').textContent='Connecting…';await restartCam();await dcFill();if(stream&&!PH.connected)setTimeout(()=>{if($('#dPhone').open)$('#dPhone').close()},700)});
$('#dcOff').addEventListener('click',()=>{if(PH.connected)return;stopCam();updCam();dcFill()});
function openPhone(){dcFill();$('#phAddr').value=SET.appAddr||'';$('#phAppShot').value=SET.appShot||'best';if(PH.app&&PH.connected)appStatus('Connected: '+(PH.label||'phone'),'ok');$('#phUrl').value=SET.phoneUrl||'';$('#phSig').value=SET.sigUrl||'';$('#phShot').value=SET.phonePhoto===false?'live':SET.phoneFrame?'frame':'photo';$('#dPhone').showModal();phoneWait()}
$('#phShot').addEventListener('change',e=>{const v=e.target.value;SET.phonePhoto=v!=='live';SET.phoneFrame=v==='frame';saveSet();
  if(PH.connected&&!PH.app){phoneSend({t:'hires',on:v==='frame'});if(v==='live')applyRes()}updCam()});
$('#bCamRe').insertAdjacentHTML('afterend','<button id="bPhoneC" title="Choose the camera: a webcam or a phone">Camera…</button>');

$('#bPhoneC').addEventListener('click',openPhone);$('#bCamStart').addEventListener('click',openPhone);
$('#projMenu').addEventListener('click',e=>{if(e.target.closest('[data-pm=phone]')){e.stopImmediatePropagation();closeMenus();openPhone()}},true);
if(SET.phoneHost)phoneListen();
/* ---------- the Android app Cranimator Camera: the phone listens, Cranimator connects to ws://<address>:8765 ----------
   text = the same JSON messages as the browser page; binary = 1 byte kind (1 live JPEG, 2 piece of a photo) + data */
const APP_PORT=8765;let appTries=0;
/* raised whenever the messages between Cranimator and the phone app change; the app sends its own number */
const CAM_PROTO=6;
function protoNote(m){if(!PH.app)return'';const p=+m.proto||CAM_PROTO;/* apps up to 1.4 send no number: they fit this Cranimator */
  return p<CAM_PROTO?'The phone app is older than this Cranimator: some functions may not work. Update Cranimator Camera on the phone.':
    p>CAM_PROTO?'The phone app is newer than this Cranimator: some functions may not work. Update Cranimator.':''}
function appUrl(a){a=(a||'').trim().replace(/^wss?:\/\//,'').replace(/^https?:\/\//,'').replace(/\/.*$/,'');if(!a)return'';return'ws://'+(/:\d+$/.test(a)?a:a+':'+APP_PORT)}
function appStatus(t,cls){const el=$('#phAppStat');if(el){el.textContent=t;el.className='hint'+(cls?' '+cls:'')}}
function appFrame(A,buf){if(A.busy){A.next=buf;return}A.busy=true;
  createImageBitmap(new Blob([buf],{type:'image/jpeg'})).then(b=>{if(PH.app===A){if(A.cv.width!==b.width||A.cv.height!==b.height){A.cv.width=b.width;A.cv.height=b.height}A.cx.drawImage(b,0,0);
      if(!A.gotFrame){A.gotFrame=true;appStatus('Connected: '+(PH.label||'phone')+(PH.protoNote?' — '+PH.protoNote:''),PH.protoNote?'bad':'ok')}}b.close()})
    .catch(()=>{}).finally(()=>{A.busy=false;if(A.next&&PH.app===A){const n=A.next;A.next=null;appFrame(A,n)}})}
const deskName=()=>'Cranimator'+(PR&&PR.name?' — '+PR.name:'');
/* another phone answers at the remembered address (the router gave the address to someone else's phone):
   leave at once, before anything is sent or changed, and ask */
function appWrongPhone(m){const addr=(SET.appAddr||'').trim(),A=PH.app;PH.appWant=false;clearTimeout(PH.appT);
  if(PH.connected)phoneLost('user');else phoneDropPc();
  appStatus(`A different phone answers at ${addr}: “${m.label||'phone'}” — not connected, nothing changed.`,'bad');
  ask('A different phone answers',[{type:'note',text:`At ${addr} there is now “${m.label||'a phone'}”, not your phone “${SET.appDevName||'used before'}”. This often happens when the Wi-Fi gives the address to another phone. Nothing was sent to it and your camera settings are as they were.`},
    {type:'note',text:'Use this phone from now on? Otherwise check the address shown on your own phone.'}],'Use this phone').then(o=>{if(!o)return;
    SET.appDev=m.dev;SET.appDevName=m.label||'';SET.appOn=true;saveSet();PH.appWant=true;appTries=0;appConnect();if(PH.app)PH.app.devOk=m.dev})}
function appConnect(){
  clearTimeout(PH.appT);const url=appUrl(SET.appAddr);if(!url||!PH.appWant)return;
  if(PH.app&&PH.app.ws.readyState<2)return;
  if(location.protocol==='https:'){appStatus('This page is opened from a secure web address and cannot reach the app. Open Cranimator from the file or use the desktop app.','bad');return}
  if(PH.connected&&!PH.app){phoneSend({t:'bye'});phoneLost('user')}
  if(!SET.deskId){SET.deskId=Math.random().toString(36).slice(2,12);saveSet()}
  let ws;try{ws=new WebSocket(url+'/?id='+SET.deskId+'&name='+encodeURIComponent(deskName())+'&proto='+CAM_PROTO)}catch(e){appStatus('Wrong address: '+e.message,'bad');return}
  ws.binaryType='arraybuffer';
  const dc={readyState:'connecting',binaryType:'arraybuffer',onmessage:null,onclose:null,send:t=>{if(ws.readyState===1)ws.send(t)}};
  const A={ws,dc,cv:null,cx:null,busy:false,next:null,gotFrame:false,last:performance.now()};PH.app=A;
  /* Wi-Fi that drops quietly leaves the socket hanging: no word from the phone for 6 s = gone */
  A.dog=setInterval(()=>{if(PH.app!==A){clearInterval(A.dog);return}if(dc.readyState==='open'&&ws.readyState===1&&(A.tick=(A.tick||0)+1)%2===0)ws.send('{"t":"ping"}');if(dc.readyState==='open'&&performance.now()-A.last>6000){const h=ws.onclose;ws.onclose=null;ws.onmessage=null;try{ws.close()}catch(e){}clearInterval(A.dog);h&&h()}},1000);
  if(!PH.connected)appStatus('Connecting to '+url.slice(5)+'…');
  ws.onopen=()=>{if(PH.app!==A)return;appTries=0;dc.readyState='open';
    A.cv=document.createElement('canvas');A.cv.width=1280;A.cv.height=960;A.cx=A.cv.getContext('2d');A.cx.fillStyle='#000';A.cx.fillRect(0,0,1280,960);
    const ms=A.cv.captureStream();phoneChannel(dc);phoneTrack(ms,ms.getVideoTracks()[0]);appStatus('Connected — waiting for the picture…','ok')};
  ws.onmessage=e=>{if(PH.app!==A)return;A.last=performance.now();
    if(typeof e.data==='string'){if(dc.onmessage)dc.onmessage({data:e.data});return}
    const u=new Uint8Array(e.data,0,1);if(!u.length)return;
    if(u[0]===1)appFrame(A,e.data.slice(1));else if(u[0]===2&&dc.onmessage)dc.onmessage({data:e.data.slice(1)})};
  ws.onclose=(e={})=>{if(PH.app!==A)return;const was=dc.readyState==='open';dc.readyState='closed';
    if(was&&dc.onclose)dc.onclose();PH.app=null;
    if(e.code===4001||e.code===4003){PH.appWant=false;clearTimeout(PH.appT);if(SET.appOn){SET.appOn=false;saveSet()}
      const who=e.code===4001?(e.reason||'').replace(/^busy:/,''):'';
      const t=e.code===4001?`The phone at ${url.slice(5)} is working with another computer${who?' (“'+who+'”)':''} — not connected, nothing changed. If it is your phone, hold the panel on the phone to release it, then connect again.`:'The phone was released on the phone itself. Connect again when you need it.';
      appStatus(t,'bad');toast(t,8000);return}
    if(!PH.appWant)return;
    const d=was?1000:Math.min(2000*(++appTries),10000);
    appStatus(was?'Connection lost — reconnecting…':'The phone does not answer at '+url.slice(5)+'. Is the app open, and are both on the same Wi-Fi? Trying again…','bad');
    PH.appT=setTimeout(appConnect,d)};
}
function appStop(){PH.appWant=false;clearTimeout(PH.appT);if(SET.appOn){SET.appOn=false;saveSet()}
  if(PH.app){if(PH.connected){phoneSend({t:'bye'});phoneLost('user')}else phoneDropPc()}appStatus('');if($('#dPhone').open)phoneWait()}
$('#phAppGo').addEventListener('click',()=>{const a=$('#phAddr').value.trim();if(!appUrl(a))return toast('Type the address shown in the app');
  SET.appAddr=a;SET.appOn=true;saveSet();if(PH.app){PH.appWant=false;if(PH.connected)phoneLost('user');else phoneDropPc()}PH.appWant=true;appTries=0;appConnect()});
$('#phAddr').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#phAppGo').click()}});
$('#phAppOff').addEventListener('click',appStop);
$('#phAppShot').addEventListener('change',e=>{SET.appShot=e.target.value;saveSet();if(PH.app&&PH.connected){phoneSend({t:'quality',v:appQuality()});updResLists()}updCam()});
/* the app is not connected by itself at start: the Camera dialog keeps its address ready */
/* ---------- layers for the phone, each switched on the phone itself:
   Onion — the phone keeps its own last photo and uses it; only when the onion frame is a different one (a frame deleted,
           insert mode, the playhead moved back, another camera) Cranimator sends that frame as a small JPEG;
   Guides — drawing layer, motion path and the project frame: drawn here, sent as a transparent picture when they change.
   Binary to the phone: 1 byte kind (3 guides, 4 onion frame) + the picture ---------- */
const OV={sig:'',busy:false,c:null,onion:'',op:null};
function phoneBin(kind,u8){const m=new Uint8Array(u8.length+1);m[0]=kind;m.set(u8,1);
  if(PH.app){if(PH.app.ws.readyState!==1)return false;PH.app.ws.send(m);return true}
  return false}
async function phoneOnion(){
  /* with stabilization on, the phone gets the aligned frame from here, never its own raw copy */
  const ins=insIdx(),f=ins>0?SC.frames[ins-1]:null,stab=!!(SET.stabOn&&stabReady()),key=!f?'none':f.id===PH.lastShotId&&!stab?'own':'img:'+f.id+(stab?':'+JSON.stringify(frameSt(f)||0):'');
  if(key===OV.onion)return;
  if(key==='none'||key==='own'){phoneSend({t:'onion',src:key});OV.onion=key;return}
  const b=getBmp(f.id);if(!b)return;/* not loaded yet: next time */
  const W=960,H=Math.round(W/aspect()),c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,W,H);contain(g,b,{x:0,y:0,w:W,h:H},frameSt(f));
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.8));if(!blob||!PH.connected)return;
  phoneSend({t:'onion',src:'image'});if(phoneBin(4,new Uint8Array(await blob.arrayBuffer())))OV.onion=key}
async function phoneGuides(){
  const W=960,H=Math.round(W/aspect());if(!OV.c)OV.c=document.createElement('canvas');const c=OV.c;if(c.width!==W||c.height!==H){c.width=W;c.height=H}
  const g=c.getContext('2d',{willReadFrequently:true});g.clearRect(0,0,W,H);
  const lay=(el,on,op)=>{if(on&&el&&el.width&&el.height){g.globalAlpha=op;g.drawImage(el,0,0,W,H);g.globalAlpha=1}};
  lay($('#draw'),SET.drawOn,SET.drawOp/100);lay($('#curv'),SET.drawOn,SET.drawOp/100);lay($('#mpath'),SET.pathOn,SET.pathOp/100);
  if(SET.pframe){const b=projBox(W,H);if(b){g.save();g.setLineDash([8,5]);g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=2;g.strokeRect(b.x+1,b.y+1,b.w-2,b.h-2);g.restore()}}
  g.save();overlays({x:0,y:0,w:W,h:H},g,2);g.restore();
  const d=g.getImageData(0,0,W,H).data;let h=0;for(let i=3;i<d.length;i+=4)if(d[i])h=(h*31+d[i]+d[i-1]*7+d[i-3]*13+i)|0;
  const sig=W+'x'+H+':'+h;if(sig===OV.sig)return;
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));if(!blob||!PH.connected)return;
  if(phoneBin(3,new Uint8Array(await blob.arrayBuffer())))OV.sig=sig}
async function phoneLayers(){if(!PH.connected||!PH.app||OV.busy||!SC||document.hidden)return;OV.busy=true;
  try{const op=SET.onionMode==='diff'?50:SET.onion;if(op!==OV.op){phoneSend({t:'onionOp',v:op});OV.op=op}await phoneOnion();await phoneGuides()}catch(e){}finally{OV.busy=false}}
setInterval(phoneLayers,700);
