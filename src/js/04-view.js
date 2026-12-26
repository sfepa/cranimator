/* ---------- drawing the view ---------- */
function cover(ctx,src,r,st){const sw=src.videoWidth||src.width,sh=src.videoHeight||src.height;if(!sw)return;const k=Math.max(r.w/sw,r.h/sh);const w=sw*k,h=sh*k,x=r.x+(r.w-w)/2,y=r.y+(r.h-h)/2;
  ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();if(st)stApply(ctx,x,y,w,st);ctx.drawImage(src,x,y,w,h);ctx.restore()}
function contain(ctx,src,r,st){const sw=src.videoWidth||src.width,sh=src.videoHeight||src.height;if(!sw)return;const k=Math.min(r.w/sw,r.h/sh);const w=sw*k,h=sh*k,x=r.x+(r.w-w)/2,y=r.y+(r.h-h)/2;
  if(st){ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();stApply(ctx,x,y,w,st);ctx.drawImage(src,x,y,w,h);ctx.restore()}else ctx.drawImage(src,x,y,w,h)}
/* camera orientation: turned 0 / 90 / 180 / 270° clockwise, then mirrored / flipped as seen on screen */
const turnQ=()=>((Math.round((+SET.turn||0)/90)%4)+4)%4;
function camDims(src=video){const w=src.videoWidth||src.width||0,h=src.videoHeight||src.height||0;return turnQ()%2?{w:h,h:w}:{w,h}}
function camXform(ctx){ctx.scale(SET.mirror?-1:1,SET.flipV?-1:1);ctx.rotate(turnQ()*Math.PI/2)}
function drawVideoTo(ctx,w,h,src=video){ctx.save();if(wbFixOn())ctx.filter='url(#wbFix)';ctx.translate(w/2,h/2);camXform(ctx);const q=turnQ()%2,a=q?h:w,b=q?w:h;ctx.drawImage(src,-a/2,-b/2,a,b);ctx.restore()}
function drawLive(r){const {w,h}=camDims();const k=Math.min(r.w/w,r.h/h);const dw=w*k,dh=h*k;vx.save();if(wbFixOn()){const f0=(vx.filter&&vx.filter!=='none'?vx.filter:'').replace(/\s*grayscale\(100%\)/,'');vx.filter=(f0?f0+' ':'')+'url(#wbFix)'+(grayOn()?' grayscale(100%)':'')}
  if(SET.stabOn&&SET.stabLive&&liveSt&&liveSt.ok&&!S.markTool&&stabReady()){vx.beginPath();vx.rect(r.x,r.y,r.w,r.h);vx.clip();stApply(vx,r.x+r.w/2-dw/2,r.y+r.h/2-dh/2,dw,liveSt)}vx.translate(r.x+r.w/2,r.y+r.h/2);camXform(vx);{const q=turnQ()%2,a=q?dh:dw,b=q?dw:dh;vx.drawImage(video,-a/2,-b/2,a,b)}vx.restore()}
function aspect(){if(SC&&SC.w)return SC.w/SC.h;{const d=camDims();if(d.w)return d.w/d.h}return 16/9}
function fitRect(W,H){const a=aspect();let w=W,h=W/a;if(h>H){h=H;w=H*a}return{x:Math.round((W-w)/2),y:Math.round((H-h)/2),w:Math.round(w),h:Math.round(h)}}
function drawIdx(i,r,alpha,comp){const f=SC.frames[i];if(!f)return;const b=getBmp(f.id);if(!b)return;vx.globalAlpha=alpha;if(comp)vx.globalCompositeOperation=comp;contain(vx,b,r,frameSt(f));vx.globalAlpha=1;vx.globalCompositeOperation='source-over'}
function drawOnion(r){
  if(!SET.onionOn)return;const ins=insIdx(),op=SET.onion/100;if(op<=0&&SET.onionMode!=='diff')return;
  if(SET.onionMode==='diff'){if(ins>0)drawIdx(ins-1,r,1,'difference');return}
  for(let i=SET.onionN;i>=1;i--)if(ins-i>=0)drawIdx(ins-i,r,op*(1-(i-1)/(SET.onionN+.5)));
  for(let i=SET.onionNextN;i>=1;i--)if(ins+i-1<len())drawIdx(ins+i-1,r,op*.7*(1-(i-1)/(SET.onionNextN+.5)));
}
function viewState(now){
  if(P.playing)return P.cur||{type:'black'};
  let live=S.pos>=len();
  let flip=S.toggleHeld;if(S.auto&&Math.floor(now/1000*SET.toggleHz)%2===1)flip=!flip;
  if(flip){if(live){const k=insIdx()-1;if(k>=0)return{type:'frame',idx:k}}else return{type:'live',raw:true}}
  return live?{type:'live'}:{type:'frame',idx:S.pos};
}
/* composition guides; also drawn into the picture sent to the phone (g = its canvas) */
function overlays(r,g0=vx,d=devicePixelRatio||1){const vx=g0;
  /* with the project frame shown, the guides belong to it; otherwise to the camera picture */
  if(SET.pframe){const b=projBox(r.w,r.h);if(b)r={x:r.x+b.x,y:r.y+b.y,w:b.w,h:b.h}}
  if(SET.mask!=='none'){const a=+SET.mask;let w=r.w,h=r.w/a;if(h>r.h){h=r.h;w=r.h*a}const x=r.x+(r.w-w)/2,y=r.y+(r.h-h)/2;
    vx.fillStyle=`rgba(0,0,0,${SET.maskOp/100})`;vx.fillRect(r.x,r.y,r.w,y-r.y);vx.fillRect(r.x,y+h,r.w,r.y+r.h-y-h);vx.fillRect(r.x,y,x-r.x,h);vx.fillRect(x+w,y,r.x+r.w-x-w,h);
    vx.strokeStyle='rgba(255,210,120,.8)';vx.lineWidth=d;vx.strokeRect(x+.5,y+.5,w-1,h-1)}
  vx.strokeStyle='rgba(255,255,255,.5)';vx.lineWidth=d;vx.beginPath();
  const gn={thirds:3,q4:4,q6:6}[SET.grid];
  if(gn)for(let i=1;i<gn;i++){const x=Math.round(r.x+r.w*i/gn)+.5,y=Math.round(r.y+r.h*i/gn)+.5;vx.moveTo(x,r.y);vx.lineTo(x,r.y+r.h);vx.moveTo(r.x,y);vx.lineTo(r.x+r.w,y)}
  if(SET.cross){const cx=r.x+r.w/2,cy=r.y+r.h/2,l=Math.min(r.w,r.h)*.04;vx.moveTo(cx-l,cy);vx.lineTo(cx+l,cy);vx.moveTo(cx,cy-l);vx.lineTo(cx,cy+l)}
  vx.stroke();
  if(SET.safe){vx.setLineDash([6*d,5*d]);vx.strokeStyle='rgba(120,200,255,.75)';for(const k of [.9,.8])vx.strokeRect(r.x+r.w*(1-k)/2,r.y+r.h*(1-k)/2,r.w*k,r.h*k);vx.setLineDash([])}
}
let hudStr='',lastPlayCell=-1,lastBmp=null,lastRef=null,lastDrawRect='';
const tailLbl=()=>layers().some(l=>refLen(l)>0)?'ref':'audio';
/* which camera is in use, for the picture's top-left line */
function camSrc(){if(PH.connected)return PH.app?(PH.usbUrl?`Camera on USB · ${PH.label||'camera'}`:`Phone app · ${PH.label||'phone'}`):`Phone in browser${PH.label?' · '+PH.label:''}`;
  if(stream&&track){const l=(track.label||'Webcam').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i,'').trim();return 'Camera · '+(l.length>34?l.slice(0,33)+'…':l)}return''}
function hud(v){
  const n=len(),fps=SC.fps,dur=`<span class="tc">/ ${tc(sceneEx()/fps)}</span>`;let s;
  const cs=camSrc(),csH=cs?`<span class="cs">${esc(cs)}</span>`:'';
  if(v.type==='live'){s=S.scrubEx!=null?`<span class="lv">● LIVE</span> · ${tailLbl()} ${pad(S.scrubEx+1)} / ${pad(n)}<span class="tc">${tc(S.scrubEx/fps)}</span>${dur}`:`<span class="lv">● LIVE</span> ${pad(insIdx()+1)} / ${pad(n)}<span class="tc">${tc(exAt(insIdx())/fps)}</span>${dur}`;s+=csH}
  else if(v.type==='tail'){s=`▶ ${tailLbl()} ${pad(Math.floor(v.ex)+1)} / ${pad(n)}<span class="tc">${tc(v.ex/fps)}</span>${dur}`}
  else if(v.type==='frame'){s=`${P.playing?'▶ ':''}${pad(v.idx+1)} / ${pad(n)}<span class="tc">${tc(exAt(v.idx)/fps)}</span>${dur}`;
    const f=SC.frames[v.idx];if(!P.playing&&f&&f.mark)s+=`<div class="mkc"><span style="color:${mkCol(f.mark)};display:flex">${STAR_OUT}</span><span>${f.note?esc(f.note):'Marked frame'}</span></div>`}
  else s='■ black';
  const fl=[];if(SET.onionOn&&SET.onion>0&&v.type==='live'&&!v.raw)fl.push((SET.onionMode==='diff'?'difference':'onion '+SET.onion+'%'));
  if(P.playing&&P.selPlay)fl.push('selection');if(SET.loop)fl.push('loop');if(SET.ping)fl.push('ping-pong');if(SET.black)fl.push('black');if(S.auto)fl.push('auto-toggle');
  if(SET.insert)fl.push('insert');if(SET.hires)fl.push('Hi-Res');if(SET.mute)fl.push('muted');if(layers().some(l=>l.on))fl.push('reference');if(S.refMove)fl.push('move reference');
  if(PH.connected&&PH.batt)fl.push(`phone battery ${PH.batt.v}%${PH.batt.ch?' · charging':''}`);
  /* states that change what is shot or shown get their own readable badge at the top right */
  updNoCam();
  {const st=[];if(!stream&&SC&&(S.pos<len()||P.playing))st.push('<span class="vs off">No camera</span>');if(ivT)st.push(`<span class="vs tl">● Time-lapse · ${ivLeft} left${ivLeft>0?` · next in ${Math.max(0,Math.ceil((ivNext-performance.now())/1000))} s`:''}</span>`);
    if(P.playing){const f=fpsNow(performance.now());if(f!=null){const slow=f<SC.fps*.9;st.push(`<span class="vs fps${slow?' slow':''}" title="${slow?'Frames are not shown in time: the computer cannot keep up':'Playback keeps the frame rate'}">▶ ${f.toFixed(1)} / ${SC.fps} fps</span>`)}}
    if(PH.connected&&PH.batt&&PH.batt.v<=15&&!PH.batt.ch)st.push(`<span class="vs bat">Phone battery ${PH.batt.v}% — plug it in</span>`);
    if(SET.proof!=='off')st.push(`<span class="vs">Proof · ${{gray:'black and white',matte:'key matte',comp:'key composite',even:'background evenness',bw:'high-contrast B/W'}[SET.proof]||SET.proof}</span>`);
    if(SET.stabOn)st.push(!stabReady()?'<span class="vs stb off">Stabilization on · no marks yet</span>':SC.frames.some(f=>!stCur(f))?'<span class="vs stb off">Stabilization on · press Analyze</span>':'<span class="vs stb">Stabilized</span>');
    const h=st.join('');if(h!==S.vstate){S.vstate=h;$('#vstate').innerHTML=h}}{const m=stHud();if(m)fl.push(m)}if(S.markTool)fl.push(S.markTool==='edit'?'marks: drag a box to move it, its corner to resize, the corner of the dashed area to change the search area · Delete removes the chosen one · then Analyze':'marks: drag a box around each cross (up to 3) · then Edit marks or Analyze');if(S.zoom>1)fl.push('zoom ×'+S.zoom);
  $('#bNotes').classList.toggle('has',!!((PR&&PR.notes)||(SC&&SC.notes)));
  {const f=S.pos<n?SC.frames[S.pos]:null;$('#tMark').classList.toggle('on',!!(f&&f.mark));$('#tIn').classList.toggle('on',hasIn());$('#tOut').classList.toggle('on',hasOut())}
  const out=s+(fl.length?`<div class="fl">${fl.join(' · ')}</div>`:'');
  if(out!==hudStr){hudStr=out;$('#hud').innerHTML=out}
}
function placeDraw(r,d){
  if(SC&&$('#draw').height!==Math.round(1920/aspect()))ensureDrawSize();/* the scene's proportions changed (e.g. the full phone photo set its size) */
  const dc=$('#draw');const key=`${r.x},${r.y},${r.w},${r.h},${d},${SET.drawOn},${SET.pathOn},${S.zoom},${SET.pframe},${PR&&PR.res}`;if(key===lastDrawRect)return;lastDrawRect=key;
  dc.style.left=r.x/d+'px';dc.style.top=r.y/d+'px';dc.style.width=r.w/d+'px';dc.style.height=r.h/d+'px';
  dc.style.display=SET.drawOn&&S.zoom===1?'block':'none';
  const cv=$('#curv');cv.style.left=dc.style.left;cv.style.top=dc.style.top;cv.style.width=dc.style.width;cv.style.height=dc.style.height;cv.style.display=dc.style.display;cv.style.opacity=SET.drawOp/100;
  const mp=$('#mpath');mp.style.left=dc.style.left;mp.style.top=dc.style.top;mp.style.width=dc.style.width;mp.style.height=dc.style.height;mp.style.display=SET.pathOn&&S.zoom===1?'block':'none';mpKey='';
  placeProjFrame(r.x/d,r.y/d,r.w/d,r.h/d);
}
function projBox(W,H){if(!PR)return null;const [pw,ph]=resWH(PR.res);if(!pw||!ph)return null;const pa=pw/ph,ca=W/H;if(Math.abs(pa-ca)<.01)return null;
  return pa>ca?{x:0,y:(H-W/pa)/2,w:W,h:W/pa}:{x:(W-H*pa)/2,y:0,w:H*pa,h:H}}
function placeProjFrame(x,y,w,h){const wr=$('#pfwrap'),b=SET.pframe&&S.zoom===1?projBox(w,h):null;wr.style.display=b?'block':'none';if(!b)return;
  Object.assign(wr.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});Object.assign($('#pframe').style,{left:b.x+'px',top:b.y+'px',width:b.w+'px',height:b.h+'px'});
  $('#pframe span').textContent='Project '+PR.res.replace('x','×')}
let viewRect={x:0,y:0,w:1,h:1};
Object.assign(S,{vz:1,px:0,py:0,zmode:'fit',customZ:null});
function srcW(){return SC&&SC.w?SC.w:camDims().w}
let fitR={x:0,y:0,w:1,h:1},stageWH=[1,1];
function setZoomMode(m){
  if(m==='custom'&&!S.customZ)m='actual';S.zmode=m;
  if(m==='fit'){S.vz=1;S.px=0;S.py=0}
  else if(m==='custom'){S.vz=S.customZ.z;S.px=S.customZ.px;S.py=S.customZ.py}
  else{const sw=srcW();S.vz=sw?sw/fitR.w:1;S.px=0;S.py=0}
  updZoomUI();
}
function updZoomUI(){const b=$('#bZoom');setBtn(b,'zoom',{fit:'Camera',project:'Project',custom:'Custom',actual:'1:1'}[S.zmode]);b.classList.toggle('on',S.zmode!=='fit')}
/* Project: the project frame fills the window (only when its shape differs from the camera picture) */
function hasProjBox(){const r=fitR;return !!(r&&r.w>1&&projBox(r.w,r.h))}
function nextZoomMode(){const m=S.zmode;if(m==='fit')return hasProjBox()?'project':'actual';if(m==='project')return 'actual';if(m==='actual')return S.customZ?'custom':'fit';return 'fit'}
function zoomView(f,clientX,clientY){
  const st=$('#stage'),br=st.getBoundingClientRect(),d=devicePixelRatio||1,[W,H]=stageWH,cx=W/2,cy=H/2;
  const mx=(clientX-br.left)*d,my=(clientY-br.top)*d,z0=S.vz,sw=srcW(),maxZ=Math.max(4,(sw?sw/fitR.w:1)*8),z1=clamp(z0*f,0.1,maxZ);
  const wx=cx+(mx-cx-S.px)/z0,wy=cy+(my-cy-S.py)/z0;S.px=mx-cx-(wx-cx)*z1;S.py=my-cy-(wy-cy)*z1;S.vz=z1;
  S.zmode=Math.abs(z1-1)<0.01&&Math.abs(S.px)<1&&Math.abs(S.py)<1?'fit':'custom';if(S.zmode==='custom')S.customZ={z:S.vz,px:S.px,py:S.py};updZoomUI();
}
{const st=$('#stage');let pan=null;
  st.addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey)||!SC)return;e.preventDefault();zoomView(Math.pow(1.0018,-e.deltaY),e.clientX,e.clientY)},{passive:false});
  st.addEventListener('pointerdown',e=>{if(!(e.ctrlKey||e.metaKey)||e.button!==0||!SC)return;e.preventDefault();e.stopPropagation();st.setPointerCapture(e.pointerId);pan={x:e.clientX,y:e.clientY,px:S.px,py:S.py};st.classList.add('panning')},true);
  st.addEventListener('pointermove',e=>{if(!pan)return;const d=devicePixelRatio||1;S.px=pan.px+(e.clientX-pan.x)*d;S.py=pan.py+(e.clientY-pan.y)*d;if(S.zmode!=='custom'){S.zmode='custom'}S.customZ={z:S.vz,px:S.px,py:S.py};updZoomUI()});
  const end=()=>{if(pan){pan=null;st.classList.remove('panning')}};st.addEventListener('pointerup',end);st.addEventListener('pointercancel',end);
  $('#zbadge').addEventListener('click',()=>setZoomMode('fit'));
  st.addEventListener('click',e=>{if(e.target.closest('button,input,select,#zbadge,#hud'))return;viewClick(e)})}
function render(now){
  const st=$('#stage'),d=devicePixelRatio||1,W=Math.round(st.clientWidth*d),H=Math.round(st.clientHeight*d);
  if(vc.width!==W||vc.height!==H){vc.width=W;vc.height=H}
  vx.fillStyle='#000';vx.fillRect(0,0,W,H);if(!SC||!W||!H)return;
  const r=fitRect(W,H);fitR=r;stageWH=[W,H];
  if(S.zmode==='actual'){const sw=srcW();if(sw)S.vz=sw/r.w}
  if(S.zmode==='project'){const b=projBox(r.w,r.h);if(b){const z=Math.min(W/b.w,H/b.h);S.vz=z;S.px=-(r.x+b.x+b.w/2-W/2)*z;S.py=-(r.y+b.y+b.h/2-H/2)*z}else{S.vz=1;S.px=0;S.py=0}}
  const z=S.vz,rT={x:W/2+S.px+(r.x-W/2)*z,y:H/2+S.py+(r.y-H/2)*z,w:r.w*z,h:r.h*z};viewRect=rT;
  {const sw=srcW(),pct=sw?Math.round(z*r.w/sw*100)+'%':Math.round(z*100)+'%';const zb=$('#zbadge');if(zb.textContent!==pct)zb.textContent=pct}
  vx.fillStyle='#0c0c0e';vx.fillRect(rT.x,rT.y,rT.w,rT.h);
  const v=viewState(now);lastView=v;
  vx.save();
  if(z!==1||S.px||S.py){vx.translate(W/2+S.px,H/2+S.py);vx.scale(z,z);vx.translate(-W/2,-H/2)}
  if(S.zoom>1){const cx=S.mx*W,cy=S.my*H;vx.translate(cx,cy);vx.scale(S.zoom,S.zoom);vx.translate(-cx,-cy)}
  const lb=SET.deflick&&v.type==='frame'&&SC.frames[v.idx]?lumaGain(FLK.gain.get(SC.frames[v.idx].id)):1;
  {const fl=[];if(SET.bright!==100||SET.contrast!==100||lb!==1)fl.push(`brightness(${SET.bright*lb}%) contrast(${SET.contrast}%)`);if(grayOn())fl.push('grayscale(100%)');if(fl.length)vx.filter=fl.join(' ')}
  if(v.type==='black'){vx.fillStyle='#000';vx.fillRect(r.x,r.y,r.w,r.h)}
  else if(v.type==='frame'){const f=SC.frames[v.idx];if(f){let b=(!P.playing&&SET.hires)?getFull(f.id):null;b=b||getBmp(f.id);
      if(b){contain(vx,b,r,frameSt(f));lastBmp=b;if(P.playing&&FPSM.last!==v.idx+':'+P.lastI){FPSM.last=v.idx+':'+P.lastI;FPSM.shown.push(now)}}else if(lastBmp){try{contain(vx,lastBmp,r)}catch(e){lastBmp=null}}}}
  else if(camReady())drawLive(r);
  else{vx.fillStyle='#555';vx.font=`${14*d}px system-ui`;vx.textAlign='center';vx.fillText('no camera image',r.x+r.w/2,r.y+r.h-20*d)}
  vx.filter='none';
  if(S.pickAt){pickColor(S.pickAt);S.pickAt=null}
  if(SET.proof!=='off'&&!grayOn()&&v.type!=='black')applyProof(W,H,rT);
  else if(v.type==='live'&&!v.raw&&!P.playing)drawOnion(r);
  if(v.type!=='black')drawRefs(r,v.type==='frame'?exAt(v.idx):v.type==='tail'?Math.floor(v.ex):S.scrubEx!=null?S.scrubEx:exAt(insIdx()));
  vx.restore();
  overlays(rT);drawMarks(rT);drawFocusRing();placeDraw(rT,d);hud(v);
  {const ci=v.type==='frame'?v.idx:insIdx(),pk=ci+'|'+SET.pathNums+'|'+drawTool;if(pk!==mpKey){mpCur=ci;mpKey=pk;drawPaths()}}
  const idx=P.playing&&v.type==='frame'?v.idx:-1;
  if(idx!==lastPlayCell){const o=tl.querySelector('.cell.play');if(o)o.classList.remove('play');
    if(idx>=0){const c=tl.querySelector(`.cell[data-i="${idx}"]`);if(c){c.classList.add('play');c.scrollIntoView({block:'nearest',inline:'nearest'})}}lastPlayCell=idx}
}
let lastView=null;
function loop(now){requestAnimationFrame(loop);try{if(P.playing)tickPlay(now);render(now);updPlayhead();updHisto(now)}catch(e){console.error(e)}}

