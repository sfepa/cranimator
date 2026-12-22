/* ---------- stabilize by registration marks ---------- */
const STAB_MIN=0.6;
const stab=()=>SC?(SC.stab||(SC.stab={marks:[],refId:null,r:0.05,ver:0})):null;
const stabReady=()=>!!(SC&&SC.stab&&SC.stab.marks.length&&SC.stab.refId&&SC.frames.some(f=>f.id===SC.stab.refId));
const STI='<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="#5ac8ff" stroke-width="1.4"><rect x="1.5" y="1.5" width="9" height="9" rx="1"/><path d="M6 3.5v5M3.5 6h5"/></svg>';
const stCur=f=>f&&f.st&&SC.stab&&f.st.v===SC.stab.ver?f.st:null;
const frameSt=f=>SET.stabOn&&!S.markTool&&stabReady()&&!f.stOff?stCur(f):null;
function stApply(ctx,ox,oy,dw,st){ctx.translate(ox+dw*st.tx,oy+dw*st.ty);ctx.rotate(st.a);ctx.translate(-ox,-oy)}
let tplCache={key:'',t:null},liveSt=null,liveBusy=false,stRunning=false;
const gcan=document.createElement('canvas'),gctx=gcan.getContext('2d',{willReadFrequently:true});
function grayOf(src,sx,sy,sw,sh,f){
  const w=Math.max(1,Math.round(sw/f)),h=Math.max(1,Math.round(sh/f));
  if(gcan.width<w||gcan.height<h){gcan.width=Math.max(gcan.width,w);gcan.height=Math.max(gcan.height,h)}
  gctx.imageSmoothingEnabled=true;gctx.imageSmoothingQuality='high';gctx.clearRect(0,0,w,h);gctx.drawImage(src,sx,sy,sw,sh,0,0,w,h);
  const px=gctx.getImageData(0,0,w,h).data,d=new Float32Array(w*h);
  for(let i=0,j=0;i<d.length;i++,j+=4)d[i]=px[j]*.299+px[j+1]*.587+px[j+2]*.114;
  return{d,w,h}}
function normTpl(g){let m=0;for(const v of g.d)m+=v;m/=g.d.length;let q=0;const d=new Float32Array(g.d.length);for(let i=0;i<d.length;i++){d[i]=g.d[i]-m;q+=d[i]*d[i]}
  q=Math.sqrt(q);if(q<1)return null;for(let i=0;i<d.length;i++)d[i]/=q;return{d,w:g.w,h:g.h}}
function ncc(I,T){
  const {d,w,h}=I,tw=T.w,th=T.h,n=tw*th,t=T.d,W1=w+1,S_=new Float64Array(W1*(h+1)),Q=new Float64Array(W1*(h+1));
  for(let y=0;y<h;y++){let rs=0,rq=0;for(let x=0;x<w;x++){const v=d[y*w+x];rs+=v;rq+=v*v;S_[(y+1)*W1+x+1]=S_[y*W1+x+1]+rs;Q[(y+1)*W1+x+1]=Q[y*W1+x+1]+rq}}
  const RW=w-tw+1,RH=h-th+1;if(RW<1||RH<1)return null;
  const out=new Float32Array(RW*RH).fill(-1);let best=-2,bx=0,by=0;
  for(let y=0;y<RH;y++)for(let x=0;x<RW;x++){
    const a=y*W1+x,b=(y+th)*W1+x,s=S_[b+tw]-S_[b]-S_[a+tw]+S_[a],q=Q[b+tw]-Q[b]-Q[a+tw]+Q[a],den=q-s*s/n;if(den<1)continue;
    let acc=0;for(let j=0;j<th;j++){const ro=(y+j)*w+x,to=j*tw;for(let i=0;i<tw;i++)acc+=d[ro+i]*t[to+i]}
    const v=acc/Math.sqrt(den);out[y*RW+x]=v;if(v>best){best=v;bx=x;by=y}}
  const g=(x,y)=>x<0||y<0||x>=RW||y>=RH?null:out[y*RW+x];let sx=0,sy=0;
  const l=g(bx-1,by),r=g(bx+1,by),u=g(bx,by-1),dn=g(bx,by+1);
  if(l!=null&&r!=null&&l>-1&&r>-1){const q=l-2*best+r;if(q<0)sx=clamp(.5*(l-r)/q,-.5,.5)}
  if(u!=null&&dn!=null&&u>-1&&dn>-1){const q=u-2*best+dn;if(q<0)sy=clamp(.5*(u-dn)/q,-.5,.5)}
  return{x:bx+sx,y:by+sy,score:best}}
async function stTemplates(){
  const s=SC.stab,key=s.refId+'|'+JSON.stringify(s.marks);if(tplCache.key===key)return tplCache.t;
  const r=await frameRec(s.refId);if(!r)return null;const bmp=await createImageBitmap(r.png),fw=bmp.width;
  const t=s.marks.map(m=>{const X=m.x*fw,Y=m.y*fw,BW=m.w*fw,BH=m.h*fw,f=Math.max(1,Math.round(Math.min(BW,BH)/36));
    return{full:normTpl(grayOf(bmp,X,Y,BW,BH,1)),coarse:normTpl(grayOf(bmp,X,Y,BW,BH,f)),f}});
  bmp.close();tplCache={key,t};return t}
function findMark(src,fw,m,T,R){
  if(!T.full||!T.coarse)return null;
  const X=m.x*fw,Y=m.y*fw,BW=T.full.w,BH=T.full.h,f=T.f,rx=X-R,ry=Y-R,rw=BW+2*R,rh=BH+2*R;
  const I=grayOf(src,rx,ry,rw,rh,f),c=ncc(I,T.coarse);if(!c)return null;
  const k=rw/I.w,ox=rx+c.x*k,oy=ry+c.y*k,pad=f+2;
  const I2=grayOf(src,Math.round(ox-pad),Math.round(oy-pad),BW+2*pad,BH+2*pad,1),c2=ncc(I2,T.full);if(!c2)return null;
  return{x:(Math.round(ox-pad)+c2.x+BW/2)/fw,y:(Math.round(oy-pad)+c2.y+BH/2)/fw,score:c2.score}}
async function stCompute(src,fw){
  const s=SC.stab,T=await stTemplates();if(!T)return null;const R=s.r*fw;
  const P=[],Qp=[];let minS=1;
  for(let i=0;i<s.marks.length;i++){const m=s.marks[i],p=findMark(src,fw,m,T[i],R);if(!p){minS=-1;continue}minS=Math.min(minS,p.score);P.push(p);Qp.push({x:m.x+m.w/2,y:m.y+m.h/2})}
  if(!P.length)return{a:0,tx:0,ty:0,s:-1,ok:false,v:s.ver};
  let a=0,pc={x:0,y:0},qc={x:0,y:0};P.forEach((p,i)=>{pc.x+=p.x/P.length;pc.y+=p.y/P.length;qc.x+=Qp[i].x/P.length;qc.y+=Qp[i].y/P.length});
  let scaleOk=true;
  if(P.length>1){let nu=0,de=0,dp=0,dq=0;P.forEach((p,i)=>{const px=p.x-pc.x,py=p.y-pc.y,qx=Qp[i].x-qc.x,qy=Qp[i].y-qc.y;nu+=px*qy-py*qx;de+=px*qx+py*qy;dp+=Math.hypot(px,py);dq+=Math.hypot(qx,qy)});
    a=Math.atan2(nu,de);scaleOk=dp>0&&Math.abs(dq/dp-1)<.02}
  const c=Math.cos(a),sn=Math.sin(a);
  return{a,tx:qc.x-(c*pc.x-sn*pc.y),ty:qc.y-(sn*pc.x+c*pc.y),s:minS,ok:minS>=STAB_MIN&&scaleOk&&P.length===s.marks.length,v:s.ver}}
async function stabFrame(f,src){
  if(!stabReady())return;if(f.st&&f.st.man&&f.st.v===SC.stab.ver)return;
  let bmp=src;if(!bmp){const r=await frameRec(f.id);if(!r)return;bmp=await createImageBitmap(r.png)}
  try{const st=f.id===SC.stab.refId?{a:0,tx:0,ty:0,s:1,ok:true,v:SC.stab.ver}:await stCompute(bmp,bmp.width);if(st)f.st=st}finally{if(!src)bmp.close()}}
async function stAnalyze(all){
  if(!stabReady()||stRunning)return;stRunning=true;cancelFlag=false;/* a Cancel pressed earlier must not stop this run */const fr=SC.frames,seen=new Set();let k=0;
  const todo=fr.filter(f=>{if(seen.has(f.id))return false;seen.add(f.id);return all||!stCur(f)});
  try{for(const f of todo){if(cancelFlag)break;setBusy(`Aligning frame ${++k} of ${todo.length}`,k/todo.length,true);if(all&&f.st&&!f.st.man)delete f.st;await stabFrame(f);
      for(const g of fr)if(g.id===f.id&&g!==f)g.st=f.st}
  }catch(e){toast('Stabilize: '+e.message)}finally{stRunning=false;hideBusy();saveScene();renderTL();stInfo()}
  const bad=fr.filter(f=>stCur(f)&&!stCur(f).ok).length;
  if(todo.length)toast(bad?`Aligned. ${bad} frame${bad===1?'':'s'} need checking (marked “!” on the timeline)`:'All frames aligned',5000)}
function stInfo(){const el=$('#stInfo');if(!el)return;const s=SC&&SC.stab;
  if(!s||!s.marks.length){el.textContent='No marks yet';return}
  const ri=SC.frames.findIndex(f=>f.id===s.refId),n=SC.frames.length,done=SC.frames.filter(f=>stCur(f)).length,bad=SC.frames.filter(f=>stCur(f)&&!stCur(f).ok).length;
  el.textContent=`${s.marks.length} mark${s.marks.length===1?'':'s'} on frame ${ri+1} · ${done}/${n} aligned${bad?` · ${bad} to check`:''}${done<n?' — press Analyze':''}`;
  $('#stR').value=s.r*100;$('#stRo').textContent=(s.r*100).toFixed(1)+'%'}
/* the marks changed: the old alignment no longer counts; nothing is analysed until Analyze is pressed */
function stChanged(){const s=stab();s.ver=(s.ver||0)+1;tplCache.key='';liveSt=null;saveScene();renderTL();stInfo()}
/* live view: measure the marks a few times a second */
const liveCan=document.createElement('canvas'),liveCtx=liveCan.getContext('2d',{willReadFrequently:true});
setInterval(async()=>{
  if(liveBusy||!SC||!stabReady()||!camReady()||!SET.stabLive||S.pos<len()||P.playing||S.markTool)return;liveBusy=true;
  try{const {w,h}=camDims();if(liveCan.width!==w||liveCan.height!==h){liveCan.width=w;liveCan.height=h}drawVideoTo(liveCtx,w,h);liveSt=await stCompute(liveCan,w)}catch(e){liveSt=null}finally{liveBusy=false}},200);
/* mark tool: drag boxes around the crosses on a shot frame */
/* mark tool: 'set' adds boxes, 'edit' moves and resizes them and the search area */
function setMarkTool(on){
  if(on==='edit'&&!(SC&&SC.stab&&SC.stab.marks.length))return toast('Set the marks first');
  if(on){if(!len())return toast('Shoot a frame with the marks first');if(drawTool)setTool(drawTool);
    /* marks already set: edit them on their own frame */
    const s=SC.stab,ri=s&&s.marks.length?SC.frames.findIndex(f=>f.id===s.refId):-1;if(ri>=0)goTo(ri);else if(S.pos>=len())goTo(len()-1)}
  S.markSel=-1;
  S.markTool=on||false;$('#stMarks').classList.toggle('on',on==='set');$('#stEdit').classList.toggle('on',on==='edit');$('#stage').classList.toggle('marking',!!on)}
{const st=$('#stage');let drag=null;
  const toWu=e=>{const d=devicePixelRatio||1,b=vc.getBoundingClientRect(),r=viewRect;return{x:((e.clientX-b.left)*d-r.x)/r.w,y:((e.clientY-b.top)*d-r.y)/r.w}};
  st.addEventListener('pointerdown',e=>{if(!S.markTool||e.button!==0||e.ctrlKey||e.metaKey)return;e.preventDefault();e.stopPropagation();
    if(S.pos>=len())goTo(len()-1);st.setPointerCapture(e.pointerId);const p=toWu(e);
    const s=SC.stab,f=SC.frames[S.pos],k=10/viewRect.w*(devicePixelRatio||1);
    if(S.markTool==='edit'){if(s&&s.marks.length&&f&&f.id===s.refId){for(let i=s.marks.length-1;i>=0;i--){const m=s.marks[i],R=s.r;
      if(Math.abs(p.x-(m.x+m.w))<k&&Math.abs(p.y-(m.y+m.h))<k){S.markSel=i;drag={edit:'size',i,p0:p,m0:{...m}};return}
      if(Math.abs(p.x-(m.x+m.w+R))<k&&Math.abs(p.y-(m.y+m.h+R))<k){S.markSel=i;drag={edit:'area',i,p0:p,m0:{...m},r0:R};return}
      if(p.x>=m.x&&p.x<=m.x+m.w&&p.y>=m.y&&p.y<=m.y+m.h){S.markSel=i;drag={edit:'move',i,p0:p,m0:{...m}};return}}}
      S.markSel=-1;return}
    S.markSel=-1;drag={x0:p.x,y0:p.y,x1:p.x,y1:p.y}},true);
  st.addEventListener('pointermove',e=>{if(!drag)return;const p=toWu(e);
    if(drag.edit){const m=SC.stab.marks[drag.i],a=drag.m0,dx=p.x-drag.p0.x,dy=p.y-drag.p0.y,mn=12/viewRect.w*(devicePixelRatio||1);
      if(drag.edit==='move'){m.x=a.x+dx;m.y=a.y+dy}else if(drag.edit==='area'){const s=SC.stab;s.r=clamp(Math.max(p.x-(m.x+m.w),p.y-(m.y+m.h)),.01,.15);$('#stR').value=s.r*100;$('#stRo').textContent=(s.r*100).toFixed(1)+'%'}else{m.w=Math.max(mn,a.w+dx);m.h=Math.max(mn,a.h+dy)}drag.moved=true;return}
    drag.x1=p.x;drag.y1=p.y;S.markDrag=drag},true);
  st.addEventListener('pointerup',e=>{if(!drag)return;const g=drag;drag=null;S.markDrag=null;
    if(g.edit){if(g.moved){SC.frames.forEach(f=>{if(f.st&&f.st.man)delete f.st});stChanged()}return}
    const x=Math.min(g.x0,g.x1),y=Math.min(g.y0,g.y1),w=Math.abs(g.x1-g.x0),h=Math.abs(g.y1-g.y0);
    if(w*viewRect.w<10||h*viewRect.w<10)return;const s=stab(),f=SC.frames[S.pos];if(!f)return;
    if(s.marks.length>=3)return toast('Up to 3 marks — clear them to start again');
    if(s.refId!==f.id&&s.marks.length)toast('Marks now use this frame as the reference');
    s.refId=f.id;s.marks.push({x,y,w,h});SC.frames.forEach(g=>{if(g.st&&g.st.man)delete g.st});if(!SET.stabOn)setOpt('stabOn',true);stChanged()},true);}
$('#stMarks').addEventListener('click',()=>setMarkTool(S.markTool==='set'?false:'set'));
$('#stEdit').addEventListener('click',()=>setMarkTool(S.markTool==='edit'?false:'edit'));
$('#stClear').addEventListener('click',()=>{const s=stab();if(!s.marks.length)return;s.marks=[];s.refId=null;SC.frames.forEach(f=>delete f.st);if(S.markTool==='edit')setMarkTool(false);stChanged();toast('Marks cleared')});
$('#stRun').addEventListener('click',()=>{if(!stabReady())return toast('Set the marks first');if(S.markTool)setMarkTool(false);stAnalyze(true)});
$('#stR').addEventListener('input',e=>{$('#stRo').textContent=(+e.target.value).toFixed(1)+'%'});
$('#stR').addEventListener('change',e=>{const s=stab();s.r=clamp(+e.target.value,1,15)/100;if(s.marks.length)stChanged();else stInfo()});
function drawMarks(r){
  const s=SC&&SC.stab,d=devicePixelRatio||1;if(!s)return;const show=S.markTool||(SET.stabMarks&&s.marks.length&&(SET.stabOn||lastView&&lastView.type==='live'));
  if(show){vx.save();vx.lineWidth=1.5*d;vx.font=`600 ${11*d}px system-ui`;
    s.marks.forEach((m,i)=>{const x=r.x+m.x*r.w,y=r.y+m.y*r.w,w=m.w*r.w,h=m.h*r.w;
      if(S.markTool){const R=s.r*r.w;vx.setLineDash([5*d,4*d]);vx.strokeStyle='rgba(90,200,255,.55)';vx.strokeRect(x-R,y-R,w+2*R,h+2*R);vx.setLineDash([]);
        if(S.markTool==='edit'){const z=3.5*d;vx.fillStyle='rgba(90,200,255,.9)';vx.beginPath();vx.arc(x+w+R,y+h+R,z,0,Math.PI*2);vx.fill();vx.strokeStyle='#000';vx.lineWidth=d;vx.stroke();vx.lineWidth=1.5*d}}
      const col=S.markTool&&i===S.markSel?'#ffd60a':'#5ac8ff';vx.strokeStyle='rgba(0,0,0,.6)';vx.lineWidth=3.5*d;vx.strokeRect(x,y,w,h);vx.strokeStyle=col;vx.lineWidth=1.5*d;vx.strokeRect(x,y,w,h);
      vx.fillStyle=col;vx.fillText(String(i+1),x+3*d,y-4*d);if(S.markTool==='edit'){const z=4*d;vx.fillRect(x+w-z,y+h-z,2*z,2*z);vx.strokeStyle='#000';vx.lineWidth=d;vx.strokeRect(x+w-z,y+h-z,2*z,2*z)}});vx.restore()}
  if(S.markDrag){const g=S.markDrag;vx.save();vx.strokeStyle='#ffd60a';vx.lineWidth=1.5*d;vx.setLineDash([4*d,3*d]);
    vx.strokeRect(r.x+Math.min(g.x0,g.x1)*r.w,r.y+Math.min(g.y0,g.y1)*r.w,Math.abs(g.x1-g.x0)*r.w,Math.abs(g.y1-g.y0)*r.w);vx.restore()}}
function stHud(){if(!stabReady()||!SET.stabLive||!lastView||lastView.type!=='live')return '';if(!liveSt)return 'marks: …';
  if(!liveSt.ok)return 'marks: not found';const fw=SC.w||camDims().w||1920;return `marks: ${(Math.hypot(liveSt.tx,liveSt.ty)*fw).toFixed(1)} px · ${(liveSt.a*180/Math.PI).toFixed(2)}°`}
function stNudge(e){
  if(!stabReady()||S.pos>=len())return false;const f=SC.frames[S.pos],fw=SC.w||1920,k=e.shiftKey?10:1;
  const st=stCur(f)?{...f.st}:{a:0,tx:0,ty:0,v:SC.stab.ver};
  switch(e.key){case'ArrowLeft':st.tx-=k/fw;break;case'ArrowRight':st.tx+=k/fw;break;case'ArrowUp':st.ty-=k/fw;break;case'ArrowDown':st.ty+=k/fw;break;
    case'[':st.a-=(e.shiftKey?1:.1)*Math.PI/180;break;case']':st.a+=(e.shiftKey?1:.1)*Math.PI/180;break;default:return false}
  pushUndo();st.man=true;st.ok=true;st.s=1;for(const g of SC.frames)if(g.id===f.id)g.st=st;if(!SET.stabOn)setOpt('stabOn',true);saveScene();renderTL();stInfo();return true}
async function projRender(id,st,gn,W,H){const r=await frameRec(id),bmp=await createImageBitmap(r.png),c=document.createElement('canvas');c.width=W;c.height=H;
  const g=c.getContext('2d');g.imageSmoothingQuality='high';cover(g,bmp,{x:0,y:0,w:W,h:H},st);bmp.close();
  if(gn){const im=g.getImageData(0,0,W,H);applyGain(im.data,gn);g.putImageData(im,0,0)}return toBlob(c,'image/png')}
async function stRender(id,st,gn){const r=await frameRec(id),bmp=await createImageBitmap(r.png),c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;
  const g=c.getContext('2d');if(st)stApply(g,0,0,bmp.width,st);g.drawImage(bmp,0,0);bmp.close();
  if(gn){const im=g.getImageData(0,0,c.width,c.height);applyGain(im.data,gn);g.putImageData(im,0,0)}return toBlob(c,'image/png')}

