/* ---------- histogram ---------- */
const hcv=document.createElement('canvas');hcv.width=192;hcv.height=108;const hctx=hcv.getContext('2d',{willReadFrequently:true});let histT=0;
function updHisto(now){
  if(!$('#p-cam').classList.contains('show')||now-histT<180||!SC)return;histT=now;
  const v=lastView,W=hcv.width,H=hcv.height;hctx.fillStyle='#000';hctx.fillRect(0,0,W,H);
  if(v&&v.type==='frame'){const f=SC.frames[v.idx];const b=f&&getBmp(f.id);if(!b)return;hctx.drawImage(b,0,0,W,H)}
  else if(v&&v.type==='live'&&camReady())drawVideoTo(hctx,W,H);
  else{drawHisto(null);return}
  const d=hctx.getImageData(0,0,W,H).data,R=new Uint32Array(256),G=new Uint32Array(256),B=new Uint32Array(256),L=new Uint32Array(256);let sum=0;
  for(let i=0;i<d.length;i+=4){const r=d[i],g=d[i+1],b=d[i+2],l=(0.2126*r+0.7152*g+0.0722*b)|0;R[r]++;G[g]++;B[b]++;L[l]++;sum+=l}
  drawHisto({R,G,B,L,n:W*H,mean:sum/(W*H)});
}
function drawHisto(h){
  const c=$('#histo'),dpr=devicePixelRatio||1,W=Math.round(c.clientWidth*dpr),H=Math.round(c.clientHeight*dpr);if(!W)return;
  if(c.width!==W||c.height!==H){c.width=W;c.height=H}
  const g=c.getContext('2d');g.clearRect(0,0,W,H);
  g.strokeStyle='#22252b';g.lineWidth=1;for(let q=1;q<4;q++){const x=Math.round(W*q/4)+.5;g.beginPath();g.moveTo(x,0);g.lineTo(x,H);g.stroke()}
  if(!h){$('#histInfo').textContent='No image';$('#histInfo').classList.remove('warn');return}
  let mx=1;for(let i=2;i<254;i++)mx=Math.max(mx,h.L[i],SET.histMode==='rgb'?Math.max(h.R[i],h.G[i],h.B[i]):0);mx*=1.08;
  const plot=(arr,fill,stroke)=>{g.beginPath();g.moveTo(0,H);for(let i=0;i<256;i++)g.lineTo(i/255*W,H-Math.min(1,arr[i]/mx)*H);g.lineTo(W,H);g.closePath();g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=dpr;g.stroke()}};
  plot(h.L,'rgba(210,212,218,.45)');
  if(SET.histMode==='rgb'){g.globalCompositeOperation='lighter';plot(h.R,'rgba(255,60,60,.28)','rgba(255,90,90,.8)');plot(h.G,'rgba(60,255,90,.22)','rgba(90,255,110,.8)');plot(h.B,'rgba(70,120,255,.3)','rgba(100,150,255,.85)');g.globalCompositeOperation='source-over'}
  const lo=(h.L[0]+h.L[1]+h.L[2])/h.n*100,hi=(h.L[253]+h.L[254]+h.L[255])/h.n*100;
  if(lo>0.5){g.fillStyle='rgba(80,140,255,.9)';g.fillRect(0,0,4*dpr,H)}if(hi>0.5){g.fillStyle='rgba(255,80,80,.9)';g.fillRect(W-4*dpr,0,4*dpr,H)}
  const el=$('#histInfo');el.textContent=`Mean ${h.mean.toFixed(0)} · clipped shadows ${lo.toFixed(1)}% · highlights ${hi.toFixed(1)}%`;el.classList.toggle('warn',lo>1||hi>1);
}

/* ---------- ruler, playhead, scrubbing, zoom ---------- */
const tlwrap=$('#tlwrap'),ruler=$('#ruler'),phead=$('#phead');let pheadX=-1;
function liveW(){return Math.max(CWe(),30)}
function liveEx(){return exAt(insIdx())}
function xOf(e){return e*CWe()+(e>=liveEx()?liveW():0)}
function xEnd(e){return e*CWe()+(e>liveEx()?liveW():0)}
function tlW(){return Math.max(sceneEx(),exAt(len()))*CWe()+liveW()+40}
function exAtX(x){const CW=CWe(),g0=liveEx()*CW,g1=g0+liveW();if(x<g0)return Math.floor(x/CW);if(x<g1)return'live';return Math.floor((x-liveW())/CW)}
function maxCW(){return Math.max(8,Math.round(SET.th*aspect()))}
function CWe(){return Math.min(SET.cw,maxCW())}
function drawRuler(){
  if(!SC)return;const dpr=devicePixelRatio||1,Wc=tlwrap.clientWidth,W=Math.round(Wc*dpr),H=Math.round(24*dpr),CW=CWe(),fps=SC.fps,sl=tlwrap.scrollLeft,LW=liveW(),L=liveEx();
  ruler.style.width=Wc+'px';if(ruler.width!==W||ruler.height!==H){ruler.width=W;ruler.height=H}
  const g=ruler.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,Wc,24);
  const total=sceneEx(),fEnd=exAt(len());
  if(fEnd<total){g.fillStyle='rgba(111,179,255,.07)';g.fillRect(xOf(fEnd)-sl,0,xEnd(total)-xOf(fEnd),24)}
  normIO();if(hasIn()||hasOut()){const a=xOf(ioA()??0)-sl,b=xEnd(ioB()??total)-sl;g.fillStyle='rgba(255,210,122,.18)';g.fillRect(a,0,b-a,24);
    /* In / Out handles: drag them along the ruler, over the frames and the reference */
    g.fillStyle='#ffd27a';if(hasIn()){g.fillRect(a,0,2,24);g.beginPath();g.moveTo(a,0);g.lineTo(a+9,0);g.lineTo(a+2,9);g.closePath();g.fill()}
    if(hasOut()){g.fillRect(b-2,0,2,24);g.beginPath();g.moveTo(b,0);g.lineTo(b-9,0);g.lineTo(b-2,9);g.closePath();g.fill()}}
  g.fillStyle='rgba(63,185,80,.16)';g.fillRect(L*CW-sl,0,LW,24);
  const steps=[1,2,5,10,20,50,100,200,500,1000,2000,5000];const major=steps.find(s=>s*CW>=56)||10000;const minor=steps.filter(s=>s<=major&&major%s===0&&s*CW>=7).shift()||major;
  const e0=Math.max(0,Math.floor((sl-LW)/CW)),e1=Math.ceil((sl+Wc)/CW);
  g.font='10px ui-monospace,Menlo,Consolas,monospace';g.textBaseline='top';
  for(let e=Math.floor(e0/minor)*minor;e<=e1;e+=minor){const x=Math.round(xOf(e)-sl)+.5,isMaj=e%major===0,beyond=e>total;
    g.fillStyle=beyond?'#3a3d44':isMaj?'#8b8f98':'#4b4f58';g.fillRect(x-.5,isMaj?12:18,1,isMaj?12:6);
    if(isMaj&&!beyond)g.fillText(String(e+1),x+3,3)}
  g.fillStyle='#ffd27a';for(let sec=Math.ceil(e0/fps);sec*fps<=Math.min(e1,total);sec++){const x=Math.round(xOf(sec*fps)-sl);g.fillRect(x-1,20,3,4)}
}
function updPlayhead(){
  if(!SC)return;const CW=CWe();let x;
  if(P.playing&&P.cur&&P.cur.type==='frame'){const f=SC.frames[P.cur.idx];const fq=Math.min(1,(P.local-P.cur.t)/P.cur.dur);x=xOf(exAt(P.cur.idx))+(P.rev?1-fq:fq)*f.hold*CW}
  else if(P.playing&&P.cur&&P.cur.type==='live'){const fq=Math.min(1,(P.local-P.cur.t)/P.cur.dur);x=liveEx()*CW+(P.rev?1-fq:fq)*liveW()}
  else if(P.playing&&P.cur&&P.cur.type==='tail'){const e=Math.floor(P.cur.ex);x=xOf(e)+(P.cur.ex-e)*CW}
  else if(S.scrubEx!=null)x=xOf(S.scrubEx);
  else if(S.pos>=len())x=liveEx()*CW;
  else x=xOf(exAt(S.pos));
  x=Math.round(x);if(x===pheadX)return;pheadX=x;phead.style.left=x+'px';
  if(P.playing||scrubbing){const sl=tlwrap.scrollLeft,w=tlwrap.clientWidth;if(x<sl+20||x>sl+w-40)tlwrap.scrollLeft=x-w*(P.playing?.15:.5)}
}
function exToFrame(ex){const c=S.cum,n=len();if(ex>=c[n])return n;let lo=0,hi=n-1;while(lo<hi){const m=(lo+hi+1)>>1;if(c[m]<=ex)lo=m;else hi=m-1}return lo}
let scrubbing=false;
function scrubAt(e){const r=tlwrap.getBoundingClientRect(),x=e.clientX-r.left+tlwrap.scrollLeft,ex=exAtX(Math.max(0,x));
  if(ex==='live'){if(S.pos<len()||P.playing||S.scrubEx!=null)goLive();return}
  const i=exToFrame(ex);
  if(i>=len()){const tailEx=ex>=exAt(len())&&ex<sceneEx()?ex:null;if(S.pos<len()||P.playing||S.scrubEx!==tailEx){goLive();S.scrubEx=tailEx;if(tailEx!=null)playAudio(tailEx/SC.fps,Math.max(1/SC.fps,.12))}}
  else if(i!==S.pos||P.playing||S.scrubEx!=null)goTo(i)}
let ioDrag=null;
function ioHit(e){if(!SC||(!hasIn()&&!hasOut()))return null;const r=tlwrap.getBoundingClientRect(),x=e.clientX-r.left+tlwrap.scrollLeft;
  if(hasIn()&&Math.abs(x-xOf(ioA()))<7)return'in';if(hasOut()&&Math.abs(x-xEnd(ioB()))<7)return'out';return null}
/* put In on exposure ex (start) or Out at exposure end ex (exclusive): on a frame or on the reference past the frames */
function ioPut(k,ex){const n=len(),fEnd=exAt(n),tot=sceneEx();
  if(k==='in'){ex=clamp(ex,0,Math.max(0,tot-1));const b=ioB();if(b!=null)ex=Math.min(ex,b-1);
    if(ex>=fEnd){SC.inT=ex;SC.inP=null}else{SC.inP=clamp(exToFrame(ex),0,Math.max(0,n-1));SC.inT=null}}
  else{ex=clamp(ex,1,Math.max(1,tot));const a=ioA();if(a!=null)ex=Math.max(ex,a+1);
    if(ex>fEnd){SC.outT=ex;SC.outP=null}else{SC.outP=clamp(exToFrame(ex-1),0,Math.max(0,n-1));SC.outT=null}}}
function ioMove(e){const r=tlwrap.getBoundingClientRect(),x=e.clientX-r.left+tlwrap.scrollLeft,CW=CWe(),L=liveEx(),LW=liveW();
  if(!sceneEx())return;let ex;
  if(x>=L*CW&&x<L*CW+LW)ex=L;else ex=Math.round((x>=L*CW+LW?x-LW:x)/CW);
  if(ioDrag==='in'){const n=len();if(ex<exAt(n))ex=exAt(clamp(exToFrame(ex),0,n))}else{const n=len();if(ex<=exAt(n)&&ex>0){const i=exToFrame(ex-1);ex=exAt(i+1)}}
  ioPut(ioDrag,ex);drawRuler()}
ruler.addEventListener('pointerdown',e=>{ruler.setPointerCapture(e.pointerId);const h=ioHit(e);if(h){ioDrag=h;pushUndo();return}scrubbing=true;scrubAt(e)});
ruler.addEventListener('pointermove',e=>{if(ioDrag){ioMove(e);return}if(scrubbing)scrubAt(e);else ruler.style.cursor=ioHit(e)?'col-resize':''});
ruler.addEventListener('pointerup',()=>{scrubbing=false;if(ioDrag){ioDrag=null;changed()}});ruler.addEventListener('pointercancel',()=>{scrubbing=false;if(ioDrag){ioDrag=null;changed()}});
tlwrap.addEventListener('scroll',drawRuler,{passive:true});
new ResizeObserver(drawRuler).observe(tlwrap);
let zoomHint=false;
function zoomTo(cw,anchorClientX){
  if(!SC)return;const cur=CWe(),mxw=maxCW(),want=Math.round(cw);cw=clamp(want,8,mxw);
  if(cw===cur){if(want>mxw&&!zoomHint){zoomHint=true;toast('Frames are at full width for this timeline height. Make the timeline taller (Alt + wheel) to zoom further.',5000)}if(SET.cw!==cw){SET.cw=cw;saveSet();syncUI()}return}
  const r=tlwrap.getBoundingClientRect(),mx=anchorClientX==null?(pheadX-tlwrap.scrollLeft):anchorClientX-r.left;
  const ex=(tlwrap.scrollLeft+mx)/cur;SET.cw=cw;saveSet();syncUI();renderTL();tlwrap.scrollLeft=ex*cw-mx;drawRuler();
}
tlwrap.addEventListener('wheel',e=>{
  if(e.altKey){e.preventDefault();setOpt('th',clamp(Math.round(SET.th*Math.pow(1.0015,-e.deltaY)),36,220));return}
  if(e.ctrlKey||e.metaKey){e.preventDefault();zoomTo(CWe()*Math.pow(1.0018,-e.deltaY),e.clientX);return}
  if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();tlwrap.scrollLeft+=e.deltaY}
},{passive:false});
$('#zIn').addEventListener('click',()=>zoomTo(CWe()*1.3));
$('#zOut').addEventListener('click',()=>zoomTo(CWe()/1.3));
$('#zFit').addEventListener('click',()=>{const ex=Math.max(1,exAt(len()));zoomTo((tlwrap.clientWidth-80)/ex,tlwrap.getBoundingClientRect().left);tlwrap.scrollLeft=0});

