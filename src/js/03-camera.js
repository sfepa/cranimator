/* ---------- camera ---------- */
let stream=null,track=null;
const camReady=()=>video.readyState>=2&&video.videoWidth>0&&!!stream;
async function startCam(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){toast('This browser gives no camera access. Open the file in Chrome, Edge or Firefox.');return}
  if(PH.connected){phoneSend({t:'bye'});phoneLost('user')}
  stopCam();
  const [w,h]=SET.res.split('x').map(Number);
  const v={width:{ideal:w},height:{ideal:h}};if(SET.cam)v.deviceId={exact:SET.cam};
  try{stream=await navigator.mediaDevices.getUserMedia({video:v,audio:false})}
  catch(e){if(SET.cam&&(e.name==='OverconstrainedError'||e.name==='NotFoundError')){SET.cam='';saveSet();return startCam()}
    toast('Camera unavailable: '+(e.name==='NotAllowedError'?'access blocked in the browser':e.message));updCam();return}
  track=stream.getVideoTracks()[0];video.srcObject=stream;
  try{await video.play()}catch(e){}
  track.addEventListener('ended',()=>{toast('Camera disconnected');stream=null;updCam()});
  await listCams();buildCamCtl();updCam();
  for(let k=0;k<40&&!video.videoWidth;k++)await sleep(50);
  const gw=video.videoWidth,gh=video.videoHeight;
  if(gw&&gh&&gw*gh<w*h*.9)toast(`The camera gives ${gw}×${gh}, not the ${w}×${h} you chose. Frames will be shot at ${gw}×${gh}. Check the resolution in the camera's own app (for a phone app, a higher resolution may be a paid option).`,9000);
}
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
  const ok=!!stream;
  $('#nocam').classList.toggle('hide',ok);
  const s=track&&track.getSettings();
  if(PH.connected){const cs=$('#camsel');let po=cs.querySelector('option[value="__phone"]');if(!po){po=document.createElement('option');po.value='__phone';cs.prepend(po)}po.textContent='Phone: '+(PH.label||'phone');cs.value='__phone';
    $('#camInfo').textContent=`${PH.label||'Phone'} · live ${video.videoWidth||'?'}×${video.videoHeight||'?'}`+(PH.photo&&SET.phonePhoto!==false?` · photos ${PH.photo.w}×${PH.photo.h}`:'');$('#camInfo').title=$('#camInfo').textContent;return}
  $('#camInfo').textContent=ok&&s?`${track.label?track.label+' · ':''}${s.width}×${s.height}${s.frameRate?', '+Math.round(s.frameRate)+' fps':''}`:'not connected';
  $('#camInfo').title=$('#camInfo').textContent;
}
if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener)navigator.mediaDevices.addEventListener('devicechange',()=>{listCams()});
video.addEventListener('loadedmetadata',updCam);
$('#camsel').addEventListener('change',e=>{if(e.target.value==='__phone')return;SET.cam=e.target.value;saveSet();startCam()});
$('#bCamStart').addEventListener('click',startCam);
$('#bCamRe').addEventListener('click',startCam);
$('#bCamList').addEventListener('click',async()=>{$('#dPhone').close();if(PH.connected)return showTab('cam');if(!stream)await startCam();else{const n=await listCams();toast(`Cameras found: ${n}. Choose one on the Camera tab.`)}showTab('cam')});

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
  for(const k in CAMP){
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
$('#bCamLock').addEventListener('click',()=>{
  if(!PH.connected&&(!track||!track.getCapabilities))return toast('No camera with manual controls');
  const caps=PH.connected?PH.caps:track.getCapabilities(),o={};
  for(const m of ['exposureMode','focusMode','whiteBalanceMode'])if(Array.isArray(caps[m])&&caps[m].includes('manual'))o[m]='manual';
  if(!Object.keys(o).length)return toast('This camera has no manual mode');
  applyCam(o);if(PH.connected){toast('Exposure, focus and white balance locked on the phone');return}camChain.then(()=>{buildCamCtl();toast('Exposure, focus and white balance locked')});
});

