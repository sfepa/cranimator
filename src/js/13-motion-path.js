/* motion paths: a path split into the frames you plan to shoot, spaced by an easing curve */
const mpc=$('#mpath'),mg=mpc.getContext('2d');let PSel=-1,mpKey='',mpCur=0;
const EASE={linear:[0,0,1,1],in:[.42,0,1,1],out:[0,0,.58,1],inout:[.42,0,.58,1],strong:[.8,0,.2,1]};
const paths=()=>SC?(SC.paths||(SC.paths=[])):[];
const bez1=(a,b,c,d,t)=>{const u=1-t;return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d};
function easeY(e,x){if(x<=0)return 0;if(x>=1)return 1;let lo=0,hi=1,t=x;for(let i=0;i<32;i++){t=(lo+hi)/2;if(bez1(0,e[0],e[2],1,t)<x)lo=t;else hi=t}return bez1(0,e[1],e[3],1,t)}
function pathSamples(c){const P=c.p,segs=[];for(let i=1;i<P.length;i++)segs.push([P[i-1],P[i]]);if(c.closed&&P.length>1)segs.push([P[P.length-1],P[0]]);
  const out=[{x:P[0].x,y:P[0].y,s:0}];let L=0;
  for(const[a,b]of segs)for(let j=1;j<=60;j++){const t=j/60,x=bez1(a.x,a.ox,b.ix,b.x,t),y=bez1(a.y,a.oy,b.iy,b.y,t),q=out[out.length-1],dl=Math.hypot(x-q.x,y-q.y);if(dl<1e-6)continue;L+=dl;out.push({x,y,s:L})}
  return out}
function atLen(S_,s){let lo=0,hi=S_.length-1;if(hi<1)return{x:S_[0].x,y:S_[0].y,dx:1,dy:0};
  while(hi-lo>1){const m=(lo+hi)>>1;if(S_[m].s<s)lo=m;else hi=m}
  const a=S_[lo],b=S_[hi],f=b.s>a.s?clamp((s-a.s)/(b.s-a.s),0,1):0,l=Math.hypot(b.x-a.x,b.y-a.y)||1;
  return{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,dx:(b.x-a.x)/l,dy:(b.y-a.y)/l}}
function pathTicks(c){const S_=pathSamples(c),L=S_[S_.length-1].s,n=clamp(c.n|0,2,999),e=c.ease||EASE.linear,r=[];
  for(let k=0;k<n;k++)r.push(atLen(S_,easeY(e,k/(n-1))*L));return r}
function drawPaths(){
  if(mpc.width!==dc.width||mpc.height!==dc.height){mpc.width=dc.width;mpc.height=dc.height}
  mg.clearRect(0,0,mpc.width,mpc.height);if(!SC||!SET.pathOn)return;
  const ed=isPathTool(),k=mpc.width/Math.max(1,mpc.clientWidth||dc.clientWidth||mpc.width);
  paths().forEach((c,ci)=>{if(!c.p.length)return;const sel=ed&&ci===CVsel,col=c.color||'#ffb020';
    if(c.p.length>1){
      mg.save();mg.lineCap='round';mg.lineJoin='round';
      const tr=()=>{mg.beginPath();mg.moveTo(c.p[0].x,c.p[0].y);for(let i=1;i<c.p.length;i++){const a=c.p[i-1],b=c.p[i];mg.bezierCurveTo(a.ox,a.oy,b.ix,b.iy,b.x,b.y)}
        if(c.closed){const a=c.p[c.p.length-1],b=c.p[0];mg.bezierCurveTo(a.ox,a.oy,b.ix,b.iy,b.x,b.y)}};
      tr();mg.strokeStyle='rgba(0,0,0,.55)';mg.lineWidth=4*k;mg.stroke();tr();mg.strokeStyle=col;mg.lineWidth=1.8*k;mg.setLineDash([7*k,5*k]);mg.stroke();mg.setLineDash([]);
      const T=pathTicks(c),n=T.length,st=(c.start||1)-1,cur=mpCur-st,step=n>40?10:n>20?5:1;
      mg.font=`600 ${11*k}px system-ui,sans-serif`;mg.textAlign='center';mg.textBaseline='middle';let lastL=null;
      T.forEach((t,i)=>{const nx=-t.dy,ny=t.dx,h=(i===0||i===n-1?9:6)*k,done=i<cur;
        mg.beginPath();mg.moveTo(t.x-nx*h,t.y-ny*h);mg.lineTo(t.x+nx*h,t.y+ny*h);mg.strokeStyle='rgba(0,0,0,.6)';mg.lineWidth=4*k;mg.stroke();
        mg.strokeStyle=done?'rgba(255,255,255,.45)':col;mg.lineWidth=2*k;mg.stroke();
        if(SET.pathNums&&(i%step===0||i===n-1||i===cur)){const lx=t.x+nx*(h+9*k),ly=t.y+ny*(h+9*k),txt=String(c.num==='rel'?i+1:st+i+1);
          if(lastL&&i!==cur&&Math.hypot(lx-lastL[0],ly-lastL[1])<16*k&&i!==n-1)return;lastL=[lx,ly];
          mg.lineWidth=3*k;mg.strokeStyle='rgba(0,0,0,.75)';mg.strokeText(txt,lx,ly);mg.fillStyle=done?'rgba(255,255,255,.55)':'#fff';mg.fillText(txt,lx,ly)}});
      if(cur>=0&&cur<n){const t=T[cur];mg.beginPath();mg.arc(t.x,t.y,10*k,0,Math.PI*2);mg.strokeStyle='rgba(0,0,0,.6)';mg.lineWidth=5*k;mg.stroke();mg.strokeStyle='#22e07a';mg.lineWidth=2.5*k;mg.stroke();
        mg.beginPath();mg.arc(t.x,t.y,2.5*k,0,Math.PI*2);mg.fillStyle='#22e07a';mg.fill()}
      if(!c.closed&&n>1){const t=T[n-1],a=Math.atan2(t.dy,t.dx),z=10*k;mg.beginPath();mg.moveTo(t.x+Math.cos(a)*z,t.y+Math.sin(a)*z);
        mg.lineTo(t.x+Math.cos(a+2.5)*z,t.y+Math.sin(a+2.5)*z);mg.lineTo(t.x+Math.cos(a-2.5)*z,t.y+Math.sin(a-2.5)*z);mg.closePath();mg.fillStyle=col;mg.fill();mg.strokeStyle='#000';mg.lineWidth=k;mg.stroke()}
      mg.restore()}
    if(!ed)return;
    c.p.forEach((q,qi)=>{const pt=sel&&qi===CVpt;
      if(sel){mg.lineWidth=1.5*k;mg.strokeStyle='rgba(255,255,255,.85)';mg.beginPath();mg.moveTo(q.ix,q.iy);mg.lineTo(q.x,q.y);mg.lineTo(q.ox,q.oy);mg.stroke();
        for(const [hx,hy] of [[q.ix,q.iy],[q.ox,q.oy]]){mg.beginPath();mg.arc(hx,hy,4.5*k,0,Math.PI*2);mg.fillStyle='#fff';mg.fill();mg.strokeStyle='#000';mg.lineWidth=k;mg.stroke()}}
      const z=(pt?7:sel?5.5:4)*k;mg.fillStyle=pt?'#ffd60a':sel?'#3b82f6':'#fff';mg.strokeStyle='#000';mg.lineWidth=k;mg.fillRect(q.x-z,q.y-z,2*z,2*z);mg.strokeRect(q.x-z,q.y-z,2*z,2*z)})
  });
}
/* panel */
const mpG=$('#mpGraph'),mgg=mpG.getContext('2d');let mpDrag=-1;
function curPath(){const L=paths();if(isPathTool()&&CVsel>=0&&L[CVsel])PSel=CVsel;if(PSel>=L.length)PSel=L.length-1;if(PSel<0&&L.length)PSel=L.length-1;return L[PSel]||null}
function updMP(){
  const L=SC?paths():[],c=curPath();$('#mpBox').hidden=!c;
  if(!c)return;$('#mpNum').value=c.num==='rel'?'rel':'abs';
  if(document.activeElement!==$('#mpN'))$('#mpN').value=c.n;if(document.activeElement!==$('#mpStart'))$('#mpStart').value=c.start||1;
  $('#mpEase').value=c.preset||'custom';drawGraph();
}
const GP={l:14,r:34,t:14,b:14,y0:-.25,y1:1.25};
function gxy(x,y){const w=mpG.width,h=mpG.height,d=devicePixelRatio||1;return[GP.l*d+x*(w-(GP.l+GP.r)*d),h-GP.b*d-(y-GP.y0)/(GP.y1-GP.y0)*(h-(GP.t+GP.b)*d)]}
function drawGraph(){
  const d=devicePixelRatio||1,W=Math.round(mpG.clientWidth*d),H=Math.round(mpG.clientHeight*d);if(!W||!H)return;
  if(mpG.width!==W||mpG.height!==H){mpG.width=W;mpG.height=H}
  const g=mgg,c=curPath();g.clearRect(0,0,W,H);if(!c)return;const e=c.ease||EASE.linear,n=clamp(c.n|0,2,999);
  const [x0,y0]=gxy(0,0),[x1,y1]=gxy(1,1);
  g.fillStyle='rgba(255,255,255,.04)';g.fillRect(x0,y1,x1-x0,y0-y1);
  g.strokeStyle='rgba(255,255,255,.08)';g.lineWidth=d;for(let i=1;i<4;i++){const[gx]=gxy(i/4,0),[,gy]=gxy(0,i/4);g.beginPath();g.moveTo(gx,y0);g.lineTo(gx,y1);g.moveTo(x0,gy);g.lineTo(x1,gy);g.stroke()}
  g.setLineDash([3*d,3*d]);g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke();g.setLineDash([]);
  const P1=gxy(e[0],e[1]),P2=gxy(e[2],e[3]);
  g.strokeStyle='rgba(255,255,255,.5)';g.beginPath();g.moveTo(x0,y0);g.lineTo(...P1);g.moveTo(x1,y1);g.lineTo(...P2);g.stroke();
  g.strokeStyle='#ffb020';g.lineWidth=2*d;g.beginPath();g.moveTo(x0,y0);g.bezierCurveTo(...P1,...P2,x1,y1);g.stroke();
  const bx=W-GP.r*d+12*d;g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=d;g.beginPath();g.moveTo(bx,y0);g.lineTo(bx,y1);g.stroke();
  const cur=mpCur-((c.start||1)-1);
  for(let i=0;i<n;i++){const x=i/(n-1),y=easeY(e,x),[px,py]=gxy(x,y),[,sy]=gxy(0,y),on=i===cur;
    g.fillStyle=on?'#22e07a':'#fff';g.beginPath();g.arc(px,py,(on?3.5:2.2)*d,0,Math.PI*2);g.fill();
    g.strokeStyle=on?'#22e07a':'#ffb020';g.lineWidth=(on?2.5:1.5)*d;g.beginPath();g.moveTo(bx-6*d,sy);g.lineTo(bx+6*d,sy);g.stroke()}
  for(const [hx,hy] of [P1,P2]){g.beginPath();g.arc(hx,hy,5.5*d,0,Math.PI*2);g.fillStyle=c.preset==='custom'?'#3b82f6':'#ddd';g.fill();g.strokeStyle='#000';g.lineWidth=d;g.stroke()}
  g.fillStyle='rgba(255,255,255,.45)';g.font=`${10*d}px system-ui`;g.textAlign='left';g.fillText('time →',x0+3*d,y0+11*d);g.save();g.translate(x0-4*d,y1+4*d);g.rotate(-Math.PI/2);g.textAlign='right';g.fillText('distance →',0,0);g.restore();
}
function mpEdit(fn){const c=curPath();if(!c)return;curveHist.push({k:'paths',j:JSON.stringify(paths())});fn(c);saveScene();drawPaths();updMP()}
$('#mpNum').addEventListener('change',e=>mpEdit(c=>c.num=e.target.value));
$('#cvDel').addEventListener('click',()=>{if(drawTool!=='curve'&&drawTool!=='cedit')return toast('Choose Edit, then a point or a curve');if(!deletePointSel()&&!deleteCurveSel())toast('Click a point or a curve first')});
$('#mpN').addEventListener('change',e=>mpEdit(c=>c.n=clamp(Math.round(+e.target.value)||2,2,999)));
$('#mpStart').addEventListener('change',e=>mpEdit(c=>c.start=Math.max(1,Math.round(+e.target.value)||1)));
$('#mpHere').addEventListener('click',()=>mpEdit(c=>c.start=insIdx()+1));
$('#mpEase').addEventListener('change',e=>mpEdit(c=>{c.preset=e.target.value;if(EASE[c.preset])c.ease=EASE[c.preset].slice()}));
$('#mpRev').addEventListener('click',()=>mpEdit(c=>{c.p.reverse();c.p.forEach(q=>{[q.ix,q.ox]=[q.ox,q.ix];[q.iy,q.oy]=[q.oy,q.iy]})}));
$('#mpTrash').addEventListener('click',()=>{if(!isPathTool()){if(PSel>=0&&paths()[PSel])return $('#mpDel').click();return toast('Choose Edit path, then a point or a path')}
  if(deletePointSel())return;if(deleteCurveSel()){PSel=-1;drawCurves();return}toast('Click a point or a path first')});
$('#mpDel').addEventListener('click',()=>{const c=curPath();if(!c)return;curveHist.push({k:'paths',j:JSON.stringify(paths())});paths().splice(PSel,1);PSel=paths().length-1;CVsel=isPathTool()?PSel:CVsel;CVpt=-1;CVnew=false;saveScene();drawCurves()});
mpG.addEventListener('pointerdown',e=>{const c=curPath();if(!c)return;const d=devicePixelRatio||1,b=mpG.getBoundingClientRect(),x=(e.clientX-b.left)*d,y=(e.clientY-b.top)*d,ea=c.ease||EASE.linear;
  const h=[gxy(ea[0],ea[1]),gxy(ea[2],ea[3])].map(([hx,hy])=>Math.hypot(hx-x,hy-y));mpDrag=h[0]<14*d&&h[0]<=h[1]?0:h[1]<14*d?1:-1;
  if(mpDrag<0)return;mpG.setPointerCapture(e.pointerId);curveHist.push({k:'paths',j:JSON.stringify(paths())})});
mpG.addEventListener('pointermove',e=>{const c=curPath(),d=devicePixelRatio||1;if(!c)return;const b=mpG.getBoundingClientRect(),x=(e.clientX-b.left)*d,y=(e.clientY-b.top)*d;
  if(mpDrag<0){const ea=c.ease||EASE.linear,near=[gxy(ea[0],ea[1]),gxy(ea[2],ea[3])].some(([hx,hy])=>Math.hypot(hx-x,hy-y)<14*d);mpG.style.cursor=near?'grab':'default';return}
  const W=mpG.width,H=mpG.height,fx=clamp((x-GP.l*d)/(W-(GP.l+GP.r)*d),0,1),fy=clamp(GP.y0+(H-GP.b*d-y)/(H-(GP.t+GP.b)*d)*(GP.y1-GP.y0),GP.y0,GP.y1);
  c.ease=(c.ease||EASE.linear).slice();c.ease[mpDrag*2]=Math.round(fx*100)/100;c.ease[mpDrag*2+1]=Math.round(fy*100)/100;c.preset='custom';drawPaths();updMP()});
mpG.addEventListener('pointerup',()=>{if(mpDrag>=0){mpDrag=-1;saveScene()}});
mpG.addEventListener('dblclick',()=>mpEdit(c=>{c.preset='inout';c.ease=EASE.inout.slice()}));
dc.addEventListener('dblclick',()=>{if(vecOn()&&CVnew){const c=curves()[CVsel];if(c&&c.p.length>2){const a=c.p[c.p.length-1],b=c.p[c.p.length-2];if(Math.hypot(a.x-b.x,a.y-b.y)<hitR())c.p.pop()}finishCurve()}});
function styleCtx(){dx.lineCap='round';dx.lineJoin='round';dx.lineWidth=SET.penSize*2*(drawTool==='eraser'?3:1);dx.strokeStyle=dx.fillStyle=SET.penColor;dx.globalCompositeOperation=drawTool==='eraser'?'destination-out':'source-over'}
function seg(a,b){styleCtx();dx.beginPath();dx.moveTo(a.x,a.y);dx.lineTo(b.x,b.y);dx.stroke();dx.globalCompositeOperation='source-over'}
function dot(p){if(drawTool==='line')return;styleCtx();dx.beginPath();dx.arc(p.x,p.y,dx.lineWidth/2,0,Math.PI*2);dx.fill();dx.globalCompositeOperation='source-over'}
$('#bDrawClr').addEventListener('click',()=>{drawHist.push(dx.getImageData(0,0,dc.width,dc.height));dx.clearRect(0,0,dc.width,dc.height);saveDraw();if((SC.curves||[]).length){curveHist.push({k:'curves',j:JSON.stringify(SC.curves)});SC.curves=[];CVsel=-1;CVnew=false;drawCurves();saveScene()}});

