/* ---------- capture ---------- */
let capturing=false,dirH=null;
const nextVFrame=()=>video.requestVideoFrameCallback?new Promise(r=>video.requestVideoFrameCallback(()=>r())):sleep(45);
/* shutter sounds, made on the spot (no sound files): pick one on the Capture tab to hear it */
function noiseHit(c,t,dur,f,q,vol){const n=Math.max(1,Math.floor(c.sampleRate*dur)),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,4);
  const s=c.createBufferSource();s.buffer=b;const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.value=f;bp.Q.value=q;const g=c.createGain();g.gain.value=vol;s.connect(bp);bp.connect(g);g.connect(c.destination);s.start(t)}
function tone(c,t,dur,f,vol,type='sine'){const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+dur+.02)}
function playShutter(kind){if(!kind||kind==='off')return;try{const c=actx(),t=c.currentTime+.005;
  if(kind==='mirror'){noiseHit(c,t,.035,2400,1.2,1.6);noiseHit(c,t+.07,.05,1300,1,1.8);noiseHit(c,t+.075,.02,5000,2,.6)}
  else if(kind==='film'){noiseHit(c,t,.04,2000,1,1.5);for(let k=0;k<9;k++)noiseHit(c,t+.16+k*.028,.018,3200-k*80,6,.35)}
  else if(kind==='tick')noiseHit(c,t,.012,4500,3,.9);
  else if(kind==='beep')tone(c,t,.09,1760,.18,'sine');
  else noiseHit(c,t,.06,2600,.7,1.4)}catch(e){}}
function shutter(){playShutter(SET.shutterSnd)}
function oldShutter(){if(!SET.shutter)return;try{const c=actx(),n=Math.floor(c.sampleRate*.06),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3)*.5;const s=c.createBufferSource();s.buffer=b;s.connect(c.destination);s.start()}catch(e){}}
async function capture(){
  if(capturing)return;
  if(!camReady()){toast('No camera connected');return}
  if(P.playing)stopPlay();
  capturing=true;if(!ivT)$('#cap').disabled=true;
  try{
    if(SET.delay>0){for(let s=SET.delay;s>0;s--){$('#count').textContent=s;$('#count').classList.add('show');await sleep(1000)}$('#count').classList.remove('show')}
    if(SET.blackout){$('#black').classList.add('show');await sleep(150);await nextVFrame()}
    if(PH.connected&&phoneShot()!=='live'){await phoneCapture();return}
    let photo=null;
    const {w,h}=photo?camDims(photo):camDims();
    const c=document.createElement('canvas');c.width=w;c.height=h;const cx=c.getContext('2d',{willReadFrequently:SET.avg>1});
    if(photo){drawVideoTo(cx,w,h,photo);photo.close()}
    else if(SET.avg>1){const acc=new Float32Array(w*h*4);
      for(let n=0;n<SET.avg;n++){if(n)await nextVFrame();drawVideoTo(cx,w,h);const dd=cx.getImageData(0,0,w,h).data;for(let i=0;i<dd.length;i++)acc[i]+=dd[i]}
      const img=cx.createImageData(w,h);for(let i=0;i<acc.length;i++)img.data[i]=acc[i]/SET.avg;cx.putImageData(img,0,0);
    }else drawVideoTo(cx,w,h);
    $('#black').classList.remove('show');
    shutter();$('#stage').classList.add('flash');setTimeout(()=>$('#stage').classList.remove('flash'),110);
    if(SC.w&&(SC.w!==w||SC.h!==h))toast(`Warning: the camera gives ${w}×${h}, but this scene's frames are ${SC.w}×${SC.h}`);
    const png=await toBlob(c,'image/png');
    const id=await storeFrame(png,c,w,h,'cap');
    if(!SC.w){SC.w=w;SC.h=h;ensureDrawSize()}
    pushUndo();
    const at=insIdx(),nf={id,hold:SET.expo,note:'',at:Date.now(),src:photo?(phoneShot()==='frame'||PH.photoSrc==='video'?'phone · video frame':'phone · full photo'):PH.connected?'phone · live picture':'camera'};SC.frames.splice(at,0,nf);
    if(stabReady())try{await stabFrame(nf,c);if(nf.st&&!nf.st.ok)toast('Registration marks not found on this shot — check it',4000)}catch(e){}
    if(SET.insert)S.insAt=at+1;
    S.pos=len();S.sel.clear();S.scrubEx=null;SC.capCount=(SC.capCount||0)+1;
    saveScene();renderTL();renderXS();
    if(PR&&PR.dir&&!PR.path)writeBackup(png,SC.capCount);
    persistOnce();
  }catch(e){toast('Capture error: '+e.message);console.error(e)}
  finally{capturing=false;$('#cap').disabled=false;$('#black').classList.remove('show');$('#count').classList.remove('show')}
}
/* phone: the shot goes on the timeline at once from the live picture; the full photo replaces it when it has arrived.
   Capture is free again as soon as the phone has taken the photo, so the puppet can be moved while the photo travels. */
async function phoneCapture(){
  $('#count').textContent='…';$('#count').classList.add('show');
  /* the flash and the sound answer the press at once; with a photo still on its way, the shot waits for it without a second flash */
  const waited=!!PH.busy;if(waited){$('#black').classList.remove('show');shutter();$('#stage').classList.add('flash');setTimeout(()=>$('#stage').classList.remove('flash'),110);await PH.busy}
  const sc=SC,p=PR,n=(sc.capCount||0)+1,job=phoneShoot();
  const {w,h}=camDims(),c=document.createElement('canvas');c.width=w;c.height=h;drawVideoTo(c.getContext('2d'),w,h);
  if(!waited){$('#black').classList.remove('show');shutter();$('#stage').classList.add('flash');setTimeout(()=>$('#stage').classList.remove('flash'),110)}
  const id=await storeFrame(await toBlob(c,'image/png'),c,w,h,'cap');
  if(!sc.w){sc.w=w;sc.h=h;ensureDrawSize()}
  pushUndo();const at=insIdx(),nf={id,hold:SET.expo,note:'',at:Date.now(),src:'phone · live picture',pend:true};sc.frames.splice(at,0,nf);PH.lastShotId=id;
  if(SET.insert)S.insAt=at+1;S.pos=len();S.sel.clear();S.scrubEx=null;sc.capCount=n;saveScene();renderTL();persistOnce();
  PH.busy=(async()=>{try{
      const photo=await createImageBitmap(await job,{imageOrientation:'from-image'});
      if(video.videoWidth&&(video.videoWidth>=video.videoHeight)!==(photo.width>=photo.height))toast('The phone photo is turned differently from the live view — hold the phone sideways and switch on auto-rotate',6000);
      const d=camDims(photo);{const [tw,th]=resWH(SET.res),k=Math.max(tw/d.w,th/d.h);if(k<1){d.w=Math.round(d.w*k/2)*2;d.h=Math.round(d.h*k/2)*2}}/* bigger than the camera resolution: scaled down, still covering it */
      const fc=document.createElement('canvas');fc.width=d.w;fc.height=d.h;{const fg=fc.getContext('2d');fg.imageSmoothingQuality='high';drawVideoTo(fg,d.w,d.h,photo)}photo.close();
      const png=await toBlob(fc,'image/png');await replaceFrame(id,png,fc,d.w,d.h,sc);
      if(sc.w===w&&sc.h===h&&(d.w!==w||d.h!==h)){sc.w=d.w;sc.h=d.h;if(sc===SC)ensureDrawSize()}
      nf.src=phoneShot()==='frame'||PH.photoSrc==='video'?'phone · video frame':'phone · full photo';delete nf.pend;
      if(sc===SC&&stabReady())try{await stabFrame(nf,fc)}catch(e){}
      if(p&&p.dir&&!p.path)writeBackup(png,n);
    }catch(e){delete nf.pend;toast(`The full photo did not arrive (${e.message}) — the live picture is kept for this frame`,6000)}
    if(sc===SC){saveScene();renderTL()}else await DB.put('scenes',sc)})();
  await job.taken;$('#count').classList.remove('show');
}
let persisted=false;function persistOnce(){if(persisted)return;persisted=true;try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}}
async function dirPerm(d){try{if(!d.queryPermission)return true;if((await d.queryPermission({mode:'readwrite'}))==='granted')return true;return(await d.requestPermission({mode:'readwrite'}))==='granted'}catch(e){return false}}
async function writeBackup(png,n){
  const d=PR&&PR.dir;if(!d)return;
  try{if(!await dirPerm(d))throw new Error('no permission to write');
    const sp=shotPath('cap',n),sub=await d.getDirectoryHandle(sp.dir,{create:true});
    const fh=await sub.getFileHandle(sp.name,{create:true});
    const w=await fh.createWritable();await w.write(png);await w.close();
  }catch(e){toast('Project folder: '+e.message)}
}
function updDir(){const el=$('#dirName');if(el)el.textContent=PR&&PR.dir?'Project folder: '+PR.dir.name:'This project has no folder on disk (browser storage only).'}

let ivT=null,ivLeft=0,ivNext=0;
function toggleIv(){
  if(ivT){clearInterval(ivT);ivT=null;updIv();return}
  if(!camReady())return toast('No camera connected');
  ivLeft=SET.ivCount;const tick=()=>{if(ivLeft<=0){toggleIv();return}ivLeft--;ivNext=performance.now()+Math.max(1,SET.ivSec)*1000;capture();updIv()};
  tick();if(ivLeft>0)ivT=setInterval(tick,Math.max(1,SET.ivSec)*1000);updIv();
}
function updIv(){$('#bIv').textContent=ivT?'Stop':'Start time-lapse';$('#bIv').classList.toggle('on',!!ivT);$('#ivStat').textContent=ivT?`${ivLeft} left`:'';keepAwake(!!ivT);
  /* while a time-lapse runs the Capture button shows it, counts down, and stops it when pressed */
  const c=$('#cap');c.classList.toggle('tl',!!ivT);setBtn(c,'rec',ivT?`Stop · ${ivLeft}`:'Capture');c.title=ivT?`Time-lapse running: ${ivLeft} frames left. Press to stop`:c.dataset.tt||'Capture';if(ivT)c.disabled=false}
/* Keep the computer and the screen awake while a time-lapse runs: the browser’s screen wake lock (Chrome, Edge, the desktop app),
   and in the desktop app also the system power blocker, which holds even when the window is minimised */
let awakeOn=false,wakeLock=null;
async function grabWake(){if(!awakeOn||wakeLock||document.visibilityState!=='visible'||!navigator.wakeLock)return;try{wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null})}catch(e){wakeLock=null}}
function keepAwake(on){if(on===awakeOn)return;awakeOn=on;
  try{window.crDesktop&&crDesktop.keepAwake&&crDesktop.keepAwake(on)}catch(e){}
  if(on)grabWake();else if(wakeLock){wakeLock.release().catch(()=>{});wakeLock=null}}
document.addEventListener('visibilitychange',grabWake);
$('#bIv').addEventListener('click',toggleIv);

/* ---------- playback ---------- */
const P={playing:false,seq:[],total:0,t0:0,cur:null,cycle:-1,a:0,ping:false};
function togglePlay(short,rev){if(P.playing){stopPlay();return}startPlay(short,rev)}
async function startPlay(short,rev=false){
  const fr=SC.frames,refEnd=refLenEx();
  /* past the shot frames (or with none shot yet): play the reference on its own, from where the playhead is */
  normIO();
  if(!short&&!rev&&(!fr.length||S.scrubEx!=null||SC.inT!=null)){let e0=SC.inT!=null?SC.inT:S.scrubEx!=null?S.scrubEx:exAt(fr.length);const e1=SC.outT!=null?SC.outT:refEnd;
    if(e1>e0){const seq=[{type:'tail',ex0:e0,ex:e0,dur:(e1-e0)/SC.fps,t:0}];let t=seq[0].dur;if(SET.black){seq.push({type:'black',dur:1,t});t+=1}
      S.scrubEx=null;Object.assign(P,{seq,total:t,a:0,aEx:e0,playing:true,t0:performance.now(),cycle:-1,cur:seq[0],ping:false,selPlay:false,rev:false});setBtn($('#bPlay'),'stop','Stop');return}
    if(!fr.length)return toast('No frames yet')}
  const selIdx=[...S.sel].filter(i=>i<fr.length).sort((x,y)=>x-y);let idxs,selPlay=false,tail=false;
  if(!short&&selIdx.length>1){idxs=rev?selIdx.slice().reverse():selIdx;selPlay=true}
  else{let a=0,b=fr.length-1;
    if(short){b=insIdx()-1;a=Math.max(0,b-SET.shortN+1)}
    else if(rev){if(SC.inP!=null)a=SC.inP;if(SC.outP!=null)b=SC.outP;if(S.pos<fr.length&&SC.outP==null&&!SET.loop&&S.pos>a)b=S.pos}
    else{if(S.pos<fr.length&&SC.inP==null&&!SET.loop&&S.pos<b)a=S.pos;if(SC.inP!=null)a=SC.inP;if(SC.outP!=null)b=SC.outP}
    if(b<a)return;idxs=[];for(let i=a;i<=b;i++)idxs.push(i);
    if(rev)idxs.reverse();
    tail=!short&&!rev&&SC.outP==null&&b===fr.length-1&&!SET.ping&&(SC.outT??refLenEx())>exAt(fr.length)}
  const fps=SC.fps,item=i=>i==='live'?{type:'live',dur:Math.max(1,SET.expo||1)/fps}:{type:'frame',idx:i,dur:fr[i].hold/fps};
  /* LIVE plays in its place: after the last frames in Short play; between two frames when it was moved there (lock off) */
  const ord=idxs.slice();
  if(short)ord.push('live');
  else if(!selPlay&&SET.insert&&S.insAt!=null){const k=ord.indexOf(S.insAt),k1=ord.indexOf(S.insAt-1);if(k>=0&&k1>=0)ord.splice(Math.max(k,k1),0,'live')}
  const seq=ord.map(item);
  if(SET.ping)for(let k=ord.length-2;k>0;k--)seq.push({...item(ord[k]),rev:true});
  if(tail){const e0=exAt(fr.length);seq.push({type:'tail',ex0:e0,ex:e0,dur:((SC.outT??refLenEx())-e0)/fps})}
  if(SET.black)seq.push({type:'black',dur:1});
  let t=0;for(const s of seq){s.t=t;t+=s.dur}
  await preload(seq.filter(s=>s.type==='frame').map(s=>fr[s.idx].id));
  S.scrubEx=null;
  Object.assign(P,{seq,total:t,a:idxs[0],aEx:null,playing:true,t0:performance.now(),cycle:-1,cur:seq[0],ping:SET.ping,selPlay,rev});
  setBtn($(rev?'#bRev':'#bPlay'),'stop','Stop');
}
/* real playback speed: pictures really put on screen against those due, in the last 2 s */
const FPSM={due:[],shown:[],last:null};
function fpsNow(now){const c=now-2000;FPSM.due=FPSM.due.filter(t=>t>c);FPSM.shown=FPSM.shown.filter(t=>t>c);if(FPSM.due.length<3)return null;
  return SC.fps*Math.min(1,FPSM.shown.length/FPSM.due.length)}
function stopPlay(){if(!P.playing)return;P.playing=false;P.cur=null;P.lastI=null;FPSM.due=[];FPSM.shown=[];FPSM.last=null;stopAudio();setBtn($('#bPlay'),'play','Play');setBtn($('#bRev'),'rplay','Reverse')}
function tickPlay(now){
  const el=(now-P.t0)/1000;
  if(!SET.loop&&el>=P.total){stopPlay();return}
  const cyc=Math.floor(el/P.total),t=el-cyc*P.total;
  if(cyc!==P.cycle){P.cycle=cyc;if(!P.rev)playAudio((P.aEx!=null?P.aEx:exAt(P.a))/SC.fps,P.ping?P.seq.filter(s=>!s.rev&&s.type==='frame').reduce((x,s)=>x+s.dur,0):null)}
  let i=0;while(i<P.seq.length-1&&P.seq[i+1].t<=t)i++;
  if(i!==P.lastI){const L=P.seq.length,k=P.lastI==null?1:((i-P.lastI)%L+L)%L||L;for(let j=0;j<k;j++)FPSM.due.push(now);P.lastI=i}
  P.cur=P.seq[i];P.local=t;if(P.cur.type==='tail')P.cur.ex=P.cur.ex0+(t-P.cur.t)*SC.fps;
  for(let k=1;k<=12;k++){const s=P.seq[(i+k)%P.seq.length];if(s.type==='frame')getBmp(SC.frames[s.idx].id)}
}

/* ---------- audio ---------- */
const A={ctx:null,buf:null,src:null,name:'',more:[]};
function actx(){if(!A.ctx)A.ctx=new(window.AudioContext||window.webkitAudioContext)();if(A.ctx.state==='suspended')A.ctx.resume();return A.ctx}
function stopAudio(){if(A.src){try{A.src.stop()}catch(e){}A.src=null}for(const x of A.more)try{x.stop()}catch(e){}A.more=[]}
function playAudio(from,dur){
  if(SET.mute)return;stopAudio();
  /* the sound of reference videos plays with the frames */
  for(const l of layers()){if(l.kind!=='video'||!l.on||l.sound===false)continue;const r=RT.get(l.id);if(!r||!r.abuf)continue;
    const c=actx(),o=from+(l.offset||0)/SC.fps;if(o<0||o>=r.abuf.duration)continue;const sn=c.createBufferSource(),g=c.createGain();sn.buffer=r.abuf;g.gain.value=SET.vol/100;sn.connect(g);g.connect(c.destination);
    if(dur!=null)sn.start(c.currentTime,o,Math.min(dur,r.abuf.duration-o));else sn.start(c.currentTime,o);A.more.push(sn)}
  if(!A.buf||SC.audOff)return;const c=actx();
  let off=from-(SC.audioOffset||0),when=c.currentTime;
  if(off<0){when-=off;if(dur!=null){dur+=off;if(dur<=0)return}off=0}
  if(off>=A.buf.duration)return;
  const s=c.createBufferSource(),g=c.createGain();s.buffer=A.buf;g.gain.value=SET.vol/100;s.connect(g);g.connect(c.destination);
  if(dur!=null)s.start(when,off,dur);else s.start(when,off);A.src=s;
}
async function loadAudio(){
  A.buf=null;A.name='';stopAudio();
  const r=await DB.get('blobs','audio:'+SC.id);
  if(r){try{A.buf=await actx().decodeAudioData(await r.blob.arrayBuffer());A.name=r.name}catch(e){toast('Could not read the audio file')}}
  $('#audioName').textContent=A.buf?`${A.name} · ${A.buf.duration.toFixed(1)} s`:'No audio loaded';$('#aOff').value=SC.audioOffset||0;
}
async function setAudio(file){
  try{const buf=await actx().decodeAudioData(await file.arrayBuffer());await DB.put('blobs',{blob:file,name:file.name},'audio:'+SC.id);A.buf=buf;A.name=file.name;
    $('#audioName').textContent=`${A.name} · ${buf.duration.toFixed(1)} s`;renderTL();toast('Audio loaded')}
  catch(e){toast('Could not read the audio: '+e.message)}
}
$('#bAudio').addEventListener('click',()=>$('#fAudio').click());
$('#hWave').addEventListener('click',e=>{if(!SC)return;if(e.target.closest('[data-eye]')){SC.audOff=!SC.audOff;saveScene();if(SC.audOff)stopAudio();drawWave();return}if(e.target.closest('[data-min]')){SC.audMin=!SC.audMin;saveScene();drawWave()}});
$('#fAudio').addEventListener('change',e=>{if(e.target.files[0])setAudio(e.target.files[0]);e.target.value=''});
$('#bAudioDel').addEventListener('click',async()=>{await DB.del('blobs','audio:'+SC.id);await loadAudio();renderTL()});
$('#aOff').addEventListener('change',e=>{SC.audioOffset=Number(e.target.value)||0;saveScene();renderTL()});
function drawWave(){
  const cv=$('#wave');$('#hWave').hidden=!(A.buf&&SC);if(!A.buf||!SC){cv.style.display='none';return}
  const mini=!!SC.audMin;$('#hWave').classList.toggle('min',mini);{const ey=$('#aEye');ey.innerHTML=SC.audOff?EYE_OFF:EYE_ON;ey.classList.toggle('off',!!SC.audOff);ey.title=SC.audOff?'The sound track is off — click to turn it on':'Turn the sound track off'}{const k=$('#aKind');k.outerHTML=kindBtn('audio',mini,'sound lane').replace('class="kind"','class="kind" id="aKind"')}cv.style.opacity=SC.audOff?.35:1;
  const fps=SC.fps,CW=CWe(),pps=CW*fps,off=SC.audioOffset||0,LW=liveW(),g0=liveEx()*CW,g1=g0+LW;
  const W=Math.min(32000,Math.max(tlW(),Math.ceil((A.buf.duration+off)*pps)+LW+4)),H=mini?17:46;
  cv.style.display='block';cv.width=W;cv.height=H;cv.style.width=W+'px';cv.style.height=H+'px';
  const g=cv.getContext('2d');g.fillStyle='#12151a';g.fillRect(0,0,W,H);
  if(mini){/* folded: just where the sound is */const a0=Math.max(0,off*fps),a1=(off+A.buf.duration)*fps;g.fillStyle='#2b4f6e';g.fillRect(Math.round(a0*CW),3,Math.max(1,Math.round((a1-a0)*CW)),H-6);return}
  g.fillStyle='rgba(63,185,80,.08)';g.fillRect(g0,0,LW,H);
  g.fillStyle='#1d2430';for(let e=0;xOf(e)<W;e++)g.fillRect(xOf(e),0,1,H);
  const data=A.buf.getChannelData(0),sr=A.buf.sampleRate;g.fillStyle='#6fb3ff';
  for(let x=0;x<W;x++){if(x>=g0&&x<g1)continue;const ex=x<g0?x/CW:(x-LW)/CW;const t0=ex/fps-off;let i0=Math.floor(t0*sr),i1=Math.floor((t0+1/pps)*sr);if(i1<=0||i0>=data.length)continue;i0=Math.max(0,i0);i1=Math.min(data.length,i1);
    let mn=1,mx=-1;const st=Math.max(1,Math.floor((i1-i0)/200));for(let i=i0;i<i1;i+=st){const v=data[i];if(v<mn)mn=v;if(v>mx)mx=v}
    if(mx<mn)continue;g.fillRect(x,H/2-mx*H/2,1,Math.max(1,(mx-mn)*H/2))}
}

