/* ---------- phone as a camera: browser page on the phone, WebRTC link, full photos on Capture ---------- */
const SIG_DEFAULT='wss://0.peerjs.com/peerjs';
const PH={sig:null,pc:null,dc:null,id:null,connected:false,info:null,caps:{},settings:{},photo:null,label:'',waiters:new Map(),rx:null,pendingIce:[]};
class Signal{
  constructor(url,id,onmsg){this.url=url;this.id=id;this.onmsg=onmsg}
  open(){return new Promise((res,rej)=>{
    const tok=Math.random().toString(36).slice(2);let ws;
    try{ws=new WebSocket(`${this.url}?key=peerjs&id=${encodeURIComponent(this.id)}&token=${tok}&version=1.5.4`)}catch(e){return rej(e)}
    this.ws=ws;let opened=false;
    ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}
      if(m.type==='OPEN'){opened=true;res()}else if(m.type==='ID-TAKEN'||m.type==='ERROR'||m.type==='INVALID-KEY')rej(new Error(m.payload&&m.payload.msg||m.type));else this.onmsg(m)};
    ws.onerror=()=>{if(!opened)rej(new Error('cannot reach the connection server'))};
    ws.onclose=()=>{clearInterval(this.hb);if(!opened)rej(new Error('connection server closed'))};
    this.hb=setInterval(()=>{if(ws.readyState===1)ws.send('{"type":"HEARTBEAT"}')},5000)})}
  send(type,dst,payload){if(this.ws&&this.ws.readyState===1)this.ws.send(JSON.stringify({type,dst,payload}))}
  close(){clearInterval(this.hb);try{this.ws.close()}catch(e){}}
}
const sigUrl=()=>(SET.sigUrl||'').trim()||SIG_DEFAULT;
function phoneLink(){const base=(SET.phoneUrl||'').trim();if(!base||!PH.id)return'';
  return base+(base.includes('#')?'&':'#')+'h='+PH.id+((SET.sigUrl||'').trim()?'&s='+encodeURIComponent(SET.sigUrl.trim()):'')}
function phoneStatus(t,cls){const el=$('#phStat');if(el){el.textContent=t;el.className='hint'+(cls?' '+cls:'')}}
function drawPhoneQR(){const box=$('#phQR');box.textContent='';const link=phoneLink();$('#phLink').textContent=link;$('#phLink').href=link||'#';
  if(!link){box.innerHTML='<p class="hint">Enter the address of the phone page above.</p>';return}
  try{const c=QR.canvas(link,5);c.style.width=c.style.height='220px';c.style.imageRendering='pixelated';box.append(c)}catch(e){box.textContent=e.message}}
async function phoneWait(){
  if(PH.connected){phoneStatus(`Connected: ${PH.label}`,'ok');drawPhoneQR();return}
  if(!(SET.phoneUrl||'').trim()){drawPhoneQR();phoneStatus('Set the phone page address first.');return}
  if(PH.sig){drawPhoneQR();return}
  PH.id='hf-'+Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);drawPhoneQR();
  phoneStatus('Connecting to the pairing server…');
  const sig=new Signal(sigUrl(),PH.id,onSignal);PH.sig=sig;
  try{await sig.open();if(PH.sig!==sig)return;phoneStatus('Scan the code with the phone camera, then tap “Connect” on the phone.')}
  catch(e){if(PH.sig!==sig)return;PH.sig=null;phoneStatus('Pairing server unavailable: '+e.message+'. Check the internet connection.','bad')}
}
function phoneReset(){if(PH.sig)PH.sig.close();PH.sig=null;PH.id=null}
async function onSignal(m){
  const p=m.payload||{};
  if(m.type==='OFFER'){
    if(PH.pc){try{PH.pc.close()}catch(e){}}
    const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});PH.pc=pc;PH.peer=m.src;PH.pendingIce=[];
    pc.onicecandidate=e=>{if(e.candidate)PH.sig&&PH.sig.send('CANDIDATE',PH.peer,{candidate:e.candidate,type:'media',connectionId:p.connectionId})};
    pc.ontrack=e=>phoneTrack(e.streams[0]||new MediaStream([e.track]),e.track);
    pc.ondatachannel=e=>phoneChannel(e.channel);
    pc.onconnectionstatechange=()=>{const s=pc.connectionState;if(s==='connected'){phoneStatus(`Connected: ${PH.label||'phone'}`,'ok');if(PH.sig){setTimeout(phoneReset,3000)}}
      if((s==='failed'||s==='closed'||s==='disconnected')&&PH.pc===pc)phoneLost(s)};
    try{await pc.setRemoteDescription(p.sdp);for(const c of PH.pendingIce)await pc.addIceCandidate(c).catch(()=>{});PH.pendingIce=[];
      const ans=await pc.createAnswer();await pc.setLocalDescription(ans);PH.sig.send('ANSWER',m.src,{sdp:pc.localDescription,type:'media',connectionId:p.connectionId});
      phoneStatus('Phone found — connecting…')}catch(e){phoneStatus('Could not connect: '+e.message,'bad')}
  }else if(m.type==='CANDIDATE'&&p.candidate){if(PH.pc&&PH.pc.remoteDescription)PH.pc.addIceCandidate(p.candidate).catch(()=>{});else PH.pendingIce.push(p.candidate)}
}
function phoneTrack(ms,tr){
  if(stream&&!PH.connected)stopCam();
  stream=ms;track=tr;video.srcObject=ms;video.play().catch(()=>{});PH.connected=true;
  tr.addEventListener('ended',()=>phoneLost('ended'));
  setTimeout(()=>{updCam();buildCamCtl()},300);toast('Phone connected as the camera');
  if($('#dPhone').open)setTimeout(()=>{if(PH.connected)$('#dPhone').close()},1500);
}
function phoneLost(why){{const po=$('#camsel option[value="__phone"]');if(po)po.remove()}
  if(!PH.connected&&!PH.pc)return;const was=PH.connected;PH.connected=false;
  try{PH.pc&&PH.pc.close()}catch(e){}PH.pc=null;PH.dc=null;
  for(const [,w] of PH.waiters)w.rej(new Error('phone disconnected'));PH.waiters.clear();
  if(stream&&video.srcObject===stream){stream=null;track=null;video.srcObject=null}
  updCam();buildCamCtl();if(was)toast('Phone disconnected — open Phone as a camera to connect again',5000);
}
function phoneChannel(dc){
  PH.dc=dc;dc.binaryType='arraybuffer';
  dc.onmessage=e=>{
    if(typeof e.data!=='string'){if(PH.rx){PH.rx.parts.push(e.data);PH.rx.got+=e.data.byteLength}return}
    let m;try{m=JSON.parse(e.data)}catch(x){return}
    if(m.t==='hello'){PH.label=m.label||'Phone';PH.caps=m.caps||{};PH.settings=m.settings||{};PH.photo=m.photo||null;PH.photoSrc=m.photoSrc||'photo';updCam();buildCamCtl();phoneStatus(`Connected: ${PH.label}`,'ok')}
    else if(m.t==='settings'){PH.settings=m.settings||PH.settings;if(m.err)toast('Phone rejected the setting: '+m.err);syncPhoneCtl()}
    else if(m.t==='photo'){PH.rx={id:m.id,size:m.size,mime:m.mime,parts:[],got:0}}
    else if(m.t==='photo-end'){const rx=PH.rx;PH.rx=null;const w=PH.waiters.get(m.id);if(!w)return;PH.waiters.delete(m.id);
      if(!rx||rx.id!==m.id||rx.got!==rx.size)w.rej(new Error('photo arrived incomplete'));else w.res(new Blob(rx.parts,{type:rx.mime||'image/jpeg'}))}
    else if(m.t==='photo-error'){const w=PH.waiters.get(m.id);if(w){PH.waiters.delete(m.id);w.rej(new Error(m.msg||'the phone could not take the photo'))}}
  };
  dc.onclose=()=>{if(PH.dc===dc)phoneLost('closed')};
}
function phoneSend(o){if(PH.dc&&PH.dc.readyState==='open')PH.dc.send(JSON.stringify(o))}
function phoneShoot(){return new Promise((res,rej)=>{
  if(!PH.dc||PH.dc.readyState!=='open')return rej(new Error('phone not connected'));
  const id=Math.random().toString(36).slice(2);const t=setTimeout(()=>{if(PH.waiters.delete(id))rej(new Error('the phone did not answer in time'))},20000);
  PH.waiters.set(id,{res:b=>{clearTimeout(t);res(b)},rej:e=>{clearTimeout(t);rej(e)}});phoneSend({t:'shoot',id})})}
function syncPhoneCtl(){const box=$('#camctl');if(!box||!PH.connected)return;
  box.querySelectorAll('[data-k]').forEach(el=>{const v=PH.settings[el.dataset.k];if(v==null||document.activeElement===el)return;el.value=v;const o=el.parentElement.querySelector('output');if(o)o.textContent=fmtNum(v)})}
/* dialog */
$('#phUrl').addEventListener('change',e=>{SET.phoneUrl=e.target.value.trim();saveSet();phoneReset();phoneWait()});
$('#phSig').addEventListener('change',e=>{SET.sigUrl=e.target.value.trim();saveSet();phoneReset();phoneWait()});
$('#phNew').addEventListener('click',()=>{phoneReset();phoneWait()});
$('#phOff').addEventListener('click',()=>{if(PH.connected){phoneSend({t:'bye'});phoneLost('user')}phoneReset();phoneWait()});
$('#phCopy').addEventListener('click',async()=>{const l=phoneLink();if(!l)return;try{await navigator.clipboard.writeText(l);toast('Link copied')}catch(e){toast(l,8000)}});
function openPhone(){$('#phUrl').value=SET.phoneUrl||'';$('#phSig').value=SET.sigUrl||'';$('#phPhoto').checked=SET.phonePhoto!==false;$('#dPhone').showModal();phoneWait()}
$('#phPhoto').addEventListener('change',e=>{SET.phonePhoto=e.target.checked;saveSet()});
$('#bCamRe').insertAdjacentHTML('afterend','<button id="bPhoneC" title="Use a phone as the camera">Phone…</button>');
$('#bCamStart').insertAdjacentHTML('afterend','<button id="bPhoneN" style="margin-left:8px">Use a phone…</button>');
$('#bPhoneC').addEventListener('click',openPhone);$('#bPhoneN').addEventListener('click',openPhone);
$('#projMenu').addEventListener('click',e=>{if(e.target.closest('[data-pm=phone]')){e.stopImmediatePropagation();closeMenus();openPhone()}},true);
$('#dPhone').addEventListener('close',()=>{if(!PH.connected)phoneReset()});
