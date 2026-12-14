/* ---------- drawing layer ---------- */
const dc=$('#draw'),dx=dc.getContext('2d');let drawTool=null,stroke=null,drawHist=[],drawSaveT=null;
/* curves and paths are kept in drawing-layer pixels: when the layer's height changes (the scene's proportions changed),
   they move with the painted layer, keeping their shape */
/* the old layer placed whole and centred in the new one, at the same proportions (a square stays a square) */
const fitMap=(h0,H,W=1920)=>{const k=Math.min(1,H/h0);return{k,dx:(W-W*k)/2,dy:(H-h0*k)/2}};
function vecFit(H){if(!SC)return;const h0=SC.vecH||H;if(h0!==H){const m=fitMap(h0,H);for(const key of ['curves','paths'])for(const c of SC[key]||[])for(const q of c.p){
    q.x=q.x*m.k+m.dx;q.ix=q.ix*m.k+m.dx;q.ox=q.ox*m.k+m.dx;q.y=q.y*m.k+m.dy;q.iy=q.iy*m.k+m.dy;q.oy=q.oy*m.k+m.dy}saveScene()}SC.vecH=H}
function ensureDrawSize(){const W=1920,H=Math.round(1920/aspect());if(dc.width===W&&dc.height===H){vecFit(H);return}
  const tmp=document.createElement('canvas');tmp.width=dc.width;tmp.height=dc.height;tmp.getContext('2d').drawImage(dc,0,0);const h0=tmp.height,m=fitMap(h0,H);dc.width=W;dc.height=H;if(h0)dx.drawImage(tmp,m.dx,m.dy,W*m.k,h0*m.k);if(h0)saveDraw();vecFit(H);lastDrawRect='';drawCurves()}
async function loadDraw(){dc.width=1920;dc.height=Math.round(1920/aspect());vecFit(dc.height);drawHist=[];curveHist=[];CVsel=-1;CVnew=false;PSel=-1;CVdrag=null;lastDrawRect='';drawCurves();
  const r=await DB.get('blobs','draw:'+SC.id);if(r){try{const b=await createImageBitmap(r.blob);dx.drawImage(b,0,0,dc.width,dc.height);b.close()}catch(e){}}drawCurves()}
function saveDraw(){clearTimeout(drawSaveT);const id=SC.id;drawSaveT=setTimeout(async()=>{try{await DB.put('blobs',{blob:await toBlob(dc,'image/png')},'draw:'+id)}catch(e){}},400)}
function setTool(t){if(vecOn()&&CVnew)finishCurve();drawTool=drawTool===t?null:t;CVsel=-1;CVpt=-1;CVnew=false;CVdrag=null;if(isPathTool()){CVsel=PSel;if(!SET.pathOn)setOpt('pathOn',true)}dc.classList.toggle('active',!!drawTool);$$('[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===drawTool));
  if(drawTool){if(!SET.drawOn)setOpt('drawOn',true);if(S.refMove){S.refMove=false;$('#stage').classList.remove('move');syncRef()}}drawCurves()}
$$('[data-tool]').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.tool)));
const dpos=e=>{const b=dc.getBoundingClientRect();return{x:(e.clientX-b.left)/b.width*dc.width,y:(e.clientY-b.top)/b.height*dc.height}};
dc.addEventListener('pointerdown',e=>{if(!drawTool)return;if(vecOn()){curveDown(e);return}dc.setPointerCapture(e.pointerId);const snapImg=dx.getImageData(0,0,dc.width,dc.height);drawHist.push(snapImg);if(drawHist.length>25)drawHist.shift();
  const p=dpos(e);stroke={p0:p,last:p,snap:snapImg};dot(p)});
dc.addEventListener('pointermove',e=>{if(vecOn()){curveMove(e);return}if(!stroke)return;const p=dpos(e);
  if(drawTool==='line'){dx.putImageData(stroke.snap,0,0);seg(stroke.p0,p)}else{seg(stroke.last,p);stroke.last=p}});
dc.addEventListener('pointerup',()=>{if(vecOn()){curveUp();return}if(stroke){stroke=null;saveDraw()}});
/* bezier curves (vector, editable) */
const cvc=$('#curv'),cg=cvc.getContext('2d');let CVsel=-1,CVpt=-1,CVdrag=null,CVnew=false,curveHist=[];
const isPathTool=()=>drawTool==='path'||drawTool==='pedit',isEditTool=()=>drawTool==='cedit'||drawTool==='pedit';
const vecOn=()=>drawTool==='curve'||drawTool==='cedit'||isPathTool(),vecKey=()=>isPathTool()?'paths':'curves';
const curves=()=>SC?(SC[vecKey()]||(SC[vecKey()]=[])):[];
const hitR=()=>11*dc.width/Math.max(1,dc.clientWidth||dc.width);
function curvePush(){curveHist.push({k:vecKey(),j:JSON.stringify(curves())});if(curveHist.length>60)curveHist.shift()}
function curvePath(c){cg.beginPath();cg.moveTo(c.p[0].x,c.p[0].y);for(let i=1;i<c.p.length;i++){const a=c.p[i-1],b=c.p[i];cg.bezierCurveTo(a.ox,a.oy,b.ix,b.iy,b.x,b.y)}
  if(c.closed&&c.p.length>1){const a=c.p[c.p.length-1],b=c.p[0];cg.bezierCurveTo(a.ox,a.oy,b.ix,b.iy,b.x,b.y);cg.closePath()}}
function drawCurves(){
  if(cvc.width!==dc.width||cvc.height!==dc.height){cvc.width=dc.width;cvc.height=dc.height}
  cg.clearRect(0,0,cvc.width,cvc.height);if(!SC){drawPaths();return}const ed=drawTool==='curve'||drawTool==='cedit',k=dc.width/Math.max(1,dc.clientWidth||dc.width);
  (SC.curves||[]).forEach((c,ci)=>{if(!c.p.length)return;
    if(c.p.length>1){curvePath(c);cg.lineCap='round';cg.lineJoin='round';cg.strokeStyle=c.color;cg.lineWidth=c.size*2;cg.stroke()}
    if(!ed)return;const sel=ci===CVsel;
    c.p.forEach((q,qi)=>{const pt=sel&&qi===CVpt;
      if(sel){cg.lineWidth=1.5*k;cg.strokeStyle='rgba(255,255,255,.85)';cg.beginPath();cg.moveTo(q.ix,q.iy);cg.lineTo(q.x,q.y);cg.lineTo(q.ox,q.oy);cg.stroke();
        for(const [hx,hy] of [[q.ix,q.iy],[q.ox,q.oy]]){cg.beginPath();cg.arc(hx,hy,4.5*k,0,Math.PI*2);cg.fillStyle='#fff';cg.fill();cg.strokeStyle='#000';cg.lineWidth=k;cg.stroke()}}
      const z=(pt?7:sel?5.5:4)*k;cg.fillStyle=pt?'#ffd60a':sel?'#3b82f6':'#fff';cg.strokeStyle='#000';cg.lineWidth=k;cg.fillRect(q.x-z,q.y-z,2*z,2*z);cg.strokeRect(q.x-z,q.y-z,2*z,2*z)})
  });
  drawPaths();updMP();
}
function curveHit(p){const r=hitR(),L=curves();
  if(CVsel>=0&&L[CVsel])for(let i=0;i<L[CVsel].p.length;i++){const q=L[CVsel].p[i];if(Math.hypot(q.ox-p.x,q.oy-p.y)<r&&(q.ox!==q.x||q.oy!==q.y))return{c:CVsel,i,h:'o'};if(Math.hypot(q.ix-p.x,q.iy-p.y)<r&&(q.ix!==q.x||q.iy!==q.y))return{c:CVsel,i,h:'i'}}
  for(let ci=L.length-1;ci>=0;ci--)for(let i=0;i<L[ci].p.length;i++){const q=L[ci].p[i];if(Math.hypot(q.x-p.x,q.y-p.y)<r)return{c:ci,i,h:'a'}}
  return null}
const newPt=p=>({x:p.x,y:p.y,ix:p.x,iy:p.y,ox:p.x,oy:p.y});
/* split the segment nearest to p into two (de Casteljau), so the line keeps its shape; the new point becomes the chosen one */
function splitAt(c,p){const n=c.p.length,segs=c.closed?n:n-1;let best=null;
  const at=(a,b,t)=>{const u=1-t;const P0=[a.x,a.y],P1=[a.ox,a.oy],P2=[b.ix,b.iy],P3=[b.x,b.y];return[0,1].map(k=>u*u*u*P0[k]+3*u*u*t*P1[k]+3*u*t*t*P2[k]+t*t*t*P3[k])};
  for(let j=0;j<segs;j++){const a=c.p[j],b=c.p[(j+1)%n];for(let t=.02;t<.99;t+=.02){const q=at(a,b,t),d=Math.hypot(q[0]-p.x,q[1]-p.y);if(!best||d<best.d)best={d,j,t}}}
  if(!best||best.d>hitR()*1.5)return false;curvePush();
  const j=best.j,t=best.t,a=c.p[j],b=c.p[(j+1)%n],L_=(u,v)=>u+(v-u)*t;
  const A=[L_(a.x,a.ox),L_(a.y,a.oy)],B=[L_(a.ox,b.ix),L_(a.oy,b.iy)],C=[L_(b.ix,b.x),L_(b.iy,b.y)],D=[L_(A[0],B[0]),L_(A[1],B[1])],E=[L_(B[0],C[0]),L_(B[1],C[1])],F=[L_(D[0],E[0]),L_(D[1],E[1])];
  a.ox=A[0];a.oy=A[1];b.ix=C[0];b.iy=C[1];c.p.splice(j+1,0,{x:F[0],y:F[1],ix:D[0],iy:D[1],ox:E[0],oy:E[1]});CVpt=j+1;return true}
/* the nearest curve line under the pointer (for choosing a curve in Edit) */
function lineHit(p){const r=hitR(),L=curves();for(let ci=L.length-1;ci>=0;ci--){const c=L[ci];if(c.p.length<2)continue;const S_=pathSamples(c);for(const q of S_)if(Math.hypot(q.x-p.x,q.y-p.y)<r)return ci}return -1}
function curveDown(e){
  dc.setPointerCapture(e.pointerId);const p=dpos(e),L=curves();
  if(isEditTool()){const h=curveHit(p);
    /* Alt+drag on a point pulls its handles out (a sharp point becomes smooth) */
    if(h&&h.h==='a'&&e.altKey){curvePush();CVsel=h.c;CVpt=h.i;CVdrag={c:h.c,i:h.i,h:'o',sym:true,pull:true};if(isPathTool())PSel=CVsel;drawCurves();return}
    if(h){curvePush();CVsel=h.c;CVpt=h.h==='a'?h.i:CVpt;CVdrag={...h,sym:true};if(isPathTool())PSel=CVsel;drawCurves();return}
    const ci=lineHit(p);
    /* a click on the chosen line adds a point there, keeping the shape */
    if(ci>=0&&ci===CVsel&&splitAt(L[ci],p)){CVdrag={c:ci,i:CVpt,h:'a'};drawCurves();return}
    /* an end point chosen: a click elsewhere carries the line on from it */
    const c=L[CVsel];if(ci<0&&c&&!c.closed&&(CVpt===0||CVpt===c.p.length-1)&&c.p.length){curvePush();const n=newPt(p);
      if(CVpt===0){c.p.unshift(n);CVpt=0;CVdrag={c:CVsel,i:0,h:'i',sym:true}}else{c.p.push(n);CVpt=c.p.length-1;CVdrag={c:CVsel,i:CVpt,h:'o',sym:true}}drawCurves();return}
    CVsel=ci;CVpt=-1;if(ci>=0&&isPathTool())PSel=ci;drawCurves();return}
  if(CVnew&&L[CVsel]){const c=L[CVsel];
    if(c.p.length>2&&Math.hypot(c.p[0].x-p.x,c.p[0].y-p.y)<hitR()){curvePush();c.closed=true;finishCurve();return}
    curvePush();c.p.push(newPt(p));CVdrag={c:CVsel,i:c.p.length-1,h:'o',sym:true};drawCurves();return}
  curvePush();L.push(isPathTool()?{color:'#ffb020',closed:false,n:12,start:insIdx()+1,num:'abs',ease:EASE.inout.slice(),preset:'inout',p:[newPt(p)]}:{color:SET.penColor,size:SET.penSize,closed:false,p:[newPt(p)]});CVsel=L.length-1;CVpt=-1;CVnew=true;CVdrag={c:CVsel,i:0,h:'o',sym:true};drawCurves();
}
function curveMove(e){
  if(!CVdrag)return;const p=dpos(e),c=curves()[CVdrag.c];if(!c)return;const q=c.p[CVdrag.i];
  if(CVdrag.h==='a'){const dx=p.x-q.x,dy=p.y-q.y;q.x+=dx;q.y+=dy;q.ix+=dx;q.iy+=dy;q.ox+=dx;q.oy+=dy}
  else{const o=CVdrag.h==='o';if(o){q.ox=p.x;q.oy=p.y}else{q.ix=p.x;q.iy=p.y}
    if(CVdrag.sym&&(!e.altKey||CVdrag.pull)){if(o){q.ix=2*q.x-p.x;q.iy=2*q.y-p.y}else{q.ox=2*q.x-p.x;q.oy=2*q.y-p.y}}}
  drawCurves();
}
function curveUp(){if(CVdrag){CVdrag=null;saveScene();updMP()}}
function finishCurve(){const L=curves();if(CVsel>=0&&L[CVsel]&&L[CVsel].p.length<2){L.splice(CVsel,1);CVsel=-1}CVnew=false;if(isPathTool()){PSel=CVsel>=0?CVsel:Math.min(PSel,L.length-1)}drawCurves();saveScene()}
/* Edit: Delete removes the chosen point; a curve left with one point goes too */
function deletePointSel(){const L=curves(),c=L[CVsel];if(!c||CVpt<0||!c.p[CVpt])return false;curvePush();c.p.splice(CVpt,1);CVpt=-1;
  if(c.p.length<2){L.splice(CVsel,1);CVsel=-1}else if(c.closed&&c.p.length<3)c.closed=false;if(isPathTool())PSel=CVsel>=0?CVsel:Math.min(PSel,L.length-1);drawCurves();saveScene();return true}
function deleteCurveSel(){if(CVsel<0||!curves()[CVsel])return false;curvePush();curves().splice(CVsel,1);CVsel=-1;CVpt=-1;CVnew=false;drawCurves();saveScene();return true}
