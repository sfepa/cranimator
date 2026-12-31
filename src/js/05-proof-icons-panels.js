/* ---------- keying soft proof (WebGL) ---------- */
const PF={gl:undefined};
const PF_VS='attribute vec2 p;varying vec2 uv;void main(){uv=vec2((p.x+1.)*.5,(1.-p.y)*.5);gl_Position=vec4(p,0.,1.);}';
const PF_FS=`precision mediump float;varying vec2 uv;uniform sampler2D t;uniform int mode;uniform vec3 key;uniform float tol,soft,thr,bsoft,spill;uniform vec3 bg;uniform int checker;uniform vec4 rect;
vec2 cbcr(vec3 c){return vec2(-.1687*c.r-.3313*c.g+.5*c.b,.5*c.r-.4187*c.g-.0813*c.b);}
vec3 heat(float x){return clamp(vec3(1.5-abs(4.*x-3.),1.5-abs(4.*x-2.),1.5-abs(4.*x-1.)),0.,1.);}
void main(){vec3 c=texture2D(t,uv).rgb;if(uv.x<rect.x||uv.y<rect.y||uv.x>rect.z||uv.y>rect.w){gl_FragColor=vec4(c,1.);return;}float Y=dot(c,vec3(.299,.587,.114));
 float d=distance(cbcr(c),cbcr(key));float a=smoothstep(tol,tol+soft+.0001,d);vec3 o;
 if(mode==1)o=vec3(a);
 else if(mode==2){vec3 s=c;if(spill>.5){if(key.g>=key.r&&key.g>=key.b)s.g=min(s.g,max(s.r,s.b));else if(key.b>=key.r&&key.b>=key.g)s.b=min(s.b,max(s.r,s.g));else s.r=min(s.r,max(s.g,s.b));}
   vec3 b=bg;if(checker==1){vec2 q=floor(gl_FragCoord.xy/16.);b=mod(q.x+q.y,2.)<1.?vec3(.33):vec3(.52);}o=mix(b,s,a);}
 else if(mode==3){o=a<.5?heat(floor(Y*20.)/20.):vec3(Y*.3);}
 else o=vec3(smoothstep(thr-bsoft-.0001,thr+bsoft+.0001,Y));
 gl_FragColor=vec4(o,1.);}`;
function pfInit(){
  if(PF.gl!==undefined)return PF.gl;
  const c=document.createElement('canvas'),gl=c.getContext('webgl',{premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true});PF.cv=c;PF.gl=gl||null;
  if(!gl){toast('Soft proof needs WebGL, which is unavailable here');return null}
  const sh=(ty,src)=>{const x=gl.createShader(ty);gl.shaderSource(x,src);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(x));return x};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,PF_VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,PF_FS));gl.linkProgram(pr);gl.useProgram(pr);
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);
  for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  PF.u={};for(const n of ['mode','key','tol','soft','thr','bsoft','spill','bg','checker','rect'])PF.u[n]=gl.getUniformLocation(pr,n);
  return gl;
}
const hex3=h=>{const n=parseInt((h||'#000000').slice(1),16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]};
function applyProof(W,H,r){
  const gl=pfInit();if(!gl)return;const c=PF.cv,u=PF.u;if(c.width!==W||c.height!==H){c.width=W;c.height=H}
  gl.viewport(0,0,W,H);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,vc);
  gl.uniform1i(u.mode,{matte:1,comp:2,even:3,bw:4}[SET.proof]||1);gl.uniform3fv(u.key,hex3(SET.keyColor));
  gl.uniform1f(u.tol,SET.keyTol/100*.3);gl.uniform1f(u.soft,SET.keySoft/100*.2);gl.uniform1f(u.thr,SET.bwThr/100);gl.uniform1f(u.bsoft,SET.bwSoft/200);gl.uniform1f(u.spill,SET.spill?1:0);
  gl.uniform3fv(u.bg,hex3({black:'#000000',white:'#ffffff',magenta:'#ff00ff',checker:'#808080'}[SET.keyBg]));gl.uniform1i(u.checker,SET.keyBg==='checker'?1:0);
  if(S.zoom>1)gl.uniform4f(u.rect,0,0,1,1);else gl.uniform4f(u.rect,r.x/W,r.y/H,(r.x+r.w)/W,(r.y+r.h)/H);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  vx.save();vx.setTransform(1,0,0,1,0,0);vx.globalAlpha=1;vx.globalCompositeOperation='source-over';vx.drawImage(c,0,0);vx.restore();
}
function pickColor(p){
  const x=clamp(Math.round(p.x)-2,0,vc.width-5),y=clamp(Math.round(p.y)-2,0,vc.height-5),d=vx.getImageData(x,y,5,5).data;let r=0,g=0,b=0;
  for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2]}const h=v=>Math.round(v/25).toString(16).padStart(2,'0');
  setOpt('keyColor','#'+h(r)+h(g)+h(b));$('#stage').classList.remove('pick');S.picking=false;$('#bPick').classList.remove('on');
  if(SET.proof==='off'||SET.proof==='bw'||SET.proof==='gray')setOpt('proof','matte');toast('Key colour set to '+SET.keyColor);
}
function toggleProof(){setOpt('proof',SET.proof==='off'?(SET.proofLast||'matte'):'off')}
$('#bProof').addEventListener('click',toggleProof);
$('#bPick').addEventListener('click',()=>{S.picking=!S.picking;$('#bPick').classList.toggle('on',S.picking);$('#stage').classList.toggle('pick',S.picking);if(S.picking)toast('Click on the background in the view')});
$('#kGreen').addEventListener('click',()=>setOpt('keyColor','#00b140'));
$('#kBlue').addEventListener('click',()=>setOpt('keyColor','#0047bb'));
vc.addEventListener('pointerdown',e=>{if(!S.picking)return;e.stopImmediatePropagation();const d=devicePixelRatio||1,b=vc.getBoundingClientRect();S.pickAt={x:(e.clientX-b.left)*d,y:(e.clientY-b.top)*d}});

/* ---------- icons / text buttons ---------- */
const IC=[['#bHome','first','First'],['#bPrev','prev','Back'],['#bRev','rplay','Reverse'],['#bPlay','play','Play'],['#bNext','next','Fwd'],['#bLive','camera','LIVE'],
  ['[data-tog=loop]','loop','Loop'],['[data-tog=ping]','ping','Ping-pong'],['#bShort','short','Short play'],['[data-tog=black]','black','Black'],
  ['#bTog','toggle','Toggle'],['[data-tog=stabOn]','stab','Stabilize'],['#bAuto','auto','Auto'],['#bZoom','zoom','Camera'],['#bProof','proof','Proof'],['#cap','rec','Capture'],
  ['#tDup','dup','Duplicate'],['#tMark','star','Mark'],['#tDel','del','Delete'],['#tHm','hminus','Hold −'],['#tHp','hplus','Hold +'],['#tRev','rev','Reverse'],
  ['#tIn','in','In'],['#tOut','out','Out'],['#tClr','clrio','Clear In/Out'],['#tUndo','undo','Undo'],['#tRedo','redo','Redo'],
  ['#zOut','zout','−'],['#zIn','zin','+'],['#zFit','fit','Fit'],
  ['#bProjMenu','folder','Project ▾'],['#bSceneMenu','scene','Scene ▾'],['#bImport','import','Import frames'],['#bNotes','notes','Notes'],['#bExport','export','Export…'],['#bFull','full','Full screen'],['#bHelp','keys','Shortcuts'],
  ['#bPanel','panel','Tools'],['[data-tog=onionOn]','onion','Onion skin'],['#bPick','pick','Pick from view'],['[data-tool=curve]','curve','Curve'],['#bRefMove','move','Move tool'],['#bRefFx','fliph','Flip horizontally'],['#bCamRe','cycle','Reconnect'],['#bCamMir','fliph','Mirror horizontally'],['#bCamFlip','flipv','Flip vertically'],['#bCamCw','rotcw','Rotate'],['#bRefFy','flipv','Flip vertically'],['#bRefImg','addimg','Add images…'],['#bRefVid','addvid','Add video…'],['#bRefDel','del','Remove'],['#bAudio','addaudio','Load audio'],['#bAudioDel','del','Remove'],['#stMarks','marks','Set marks'],['#stEdit','markedit','Edit marks'],['#stClear','del','Clear marks'],['#stRun','analyze','Analyze all frames'],['[data-tool=pen]','pen','Pen'],['[data-tool=line]','line','Line'],['[data-tool=eraser]','eraser','Eraser'],['[data-tool=cedit]','nodes','Edit'],['#cvDel','del','Delete'],['[data-tool=path]','path','Draw path'],['[data-tool=pedit]','pathedit','Edit path'],['#mpTrash','del','Delete'],
  ['[data-tab=shoot]','camera','Capture'],['[data-tab=onion]','onion','Onion'],['[data-tab=cam]','sliders','Camera'],['[data-tab=layers]','grid','Guides'],['[data-tab=ref]','image','Reference'],
  ['[data-tab=audio]','audio','Audio'],['[data-tab=fix]','stab','Correct'],['[data-tab=play]','playback','Playback'],['[data-tab=key]','proof','Proof'],['[data-tab=proj]','folder','Project'],['[data-tab=phone]','phone','Phone']];
function setBtn(b,ic,txt){b.classList.add('ib');b.innerHTML=`<svg class="i" aria-hidden="true"><use href="#i-${ic}"/></svg><span class="t"></span>`;b.querySelector('.t').textContent=txt;
  if(!b.dataset.tt)b.dataset.tt=b.title||'';b.title=b.dataset.tt?(b.dataset.tt.toLowerCase().startsWith(txt.toLowerCase())?b.dataset.tt:txt+' — '+b.dataset.tt):txt;b.setAttribute('aria-label',txt)}
for(const [sel,ic,txt] of IC)for(const b of $$(sel))setBtn(b,ic,txt);
$$('.tgrp button:not(.txt)').forEach(b=>b.classList.add('io'));
['#bRefDel','#bAudioDel','#stClear','#cvDel','#mpTrash'].forEach(q=>{const b=$(q);if(b)b.classList.add('io')});/* every Remove / Delete / Clear in the Tools tabs is a trash icon, the same everywhere *//* tool buttons: icon only, the name is in the tooltip */
{const b=$('#bPanel');b.dataset.side='';}

/* Tools → Camera: the same Shot quality list as in the Camera dialog, shown while a phone is connected */
function updTcShot(){const row=$('#tcShotRow'),sel=$('#tcShot');if(!row)return;const on=!!PH.connected;row.hidden=!on;if(!on)return;
  const src=PH.app?$('#phAppShot'):$('#phShot'),v=PH.app?(SET.appShot||'best'):(SET.phonePhoto===false?'live':SET.phoneFrame?'frame':'photo');
  if(sel.dataset.kind!==(PH.app?'app':'web')){sel.innerHTML=src.innerHTML;sel.dataset.kind=PH.app?'app':'web'}sel.value=v}
$('#tcShot').addEventListener('change',e=>{const src=PH.app?$('#phAppShot'):$('#phShot');src.value=e.target.value;src.dispatchEvent(new Event('change'))});
/* ---------- Notes for the project and the scene ---------- */
$('#bNotes').addEventListener('click',()=>{if(!PR||!SC)return toast('Open a project first');$('#ntProj').value=PR.notes||'';$('#ntScene').value=SC.notes||'';
  $('#ntScL').textContent='Scene “'+(SC.name||'Scene')+'” — what happens in it, from the script; notes for this scene';$('#dNotes').showModal()});
$('#ntProj').addEventListener('input',e=>{if(!PR)return;PR.notes=e.target.value;saveProj()});
$('#ntScene').addEventListener('input',e=>{if(!SC)return;SC.notes=e.target.value;saveScene()});
/* ---------- Tools headings fold their section (click the arrow); remembered ---------- */
function foldSet(h,on,quiet){h.classList.toggle('fold',on);for(let el=h.nextElementSibling;el&&el.tagName!=='H4';el=el.nextElementSibling)el.classList.toggle('folded',on);
  if(!quiet){const f=new Set(SET.folds||[]);on?f.add(h.dataset.fk):f.delete(h.dataset.fk);SET.folds=[...f];saveSet()}}
for(const h of $$('.pane h4')){const pane=h.closest('.pane');h.dataset.fk=(pane&&pane.id||'')+':'+h.firstChild.textContent.trim();
  const ch=document.createElement('span');ch.className='fchev';ch.title='Fold or unfold';h.append(ch);
  ch.addEventListener('click',e=>{e.stopPropagation();foldSet(h,!h.classList.contains('fold'))});
  if((SET.folds||[]).includes(h.dataset.fk))foldSet(h,true,true)}
/* ---------- descriptions: inline text or (i) tooltips ---------- */
const tipEl=document.createElement('div');tipEl.id='tip';document.body.append(tipEl);
/* an explanation (p.hint) is shown only with Show descriptions on; otherwise an (i) next to the control holds it as a tooltip.
   Paragraphs side by side share one (i). Status lines (with an id, or holding a button or a link) stay as they are,
   unless marked .expl. setDesc() changes an explanation's words later. */
const escH=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function descify(p){if(p.classList.contains('desc'))return;p.classList.add('desc');
  const prevP=p.previousElementSibling;if(prevP&&prevP._info&&prevP.classList.contains('desc')){p._info=prevP._info;p._info.dataset.tip+='<br><br>'+escH(p.textContent);return}
  const i=document.createElement('span');i.className='info';i.tabIndex=0;i.textContent='i';i.dataset.tip=escH(p.textContent);i.setAttribute('aria-label',p.textContent);
  i.addEventListener('click',e=>{e.preventDefault();e.stopPropagation()});
  let prev=p.previousElementSibling;while(prev&&prev.matches('p.hint[id]'))prev=prev.previousElementSibling;
  if(prev&&prev.matches('.fld'))(prev.querySelector(':scope>span')||prev).append(i);
  else if(prev&&prev.matches('h3,h4,label,.row,.prow,.prex,.sl'))prev.append(i);
  else{p.before(i);if(p.dataset.when)i.dataset.when=p.dataset.when}
  p._info=i}
function setDesc(p,text){if(!p)return;p.textContent=text;if(p._info){p._info.dataset.tip=escH(text);p._info.setAttribute('aria-label',text)}}
for(const p of $$('.side p.hint, dialog.pd p.hint, #dPrefs p.hint, #splash p.hint, p.hint.expl'))
  if((!p.id||p.classList.contains('expl'))&&!p.querySelector('button,a,input')&&!p.closest('#dHelpDoc'))descify(p);
function showTip(t){const host=t.closest('dialog[open]')||document.body;if(tipEl.parentNode!==host)host.append(tipEl);tipEl.innerHTML=t.dataset.tip;tipEl.classList.add('show');const r=t.getBoundingClientRect(),w=tipEl.offsetWidth,h=tipEl.offsetHeight;
  const x=Math.min(innerWidth-w-8,Math.max(8,r.right-w));let y=r.bottom+6;if(y+h>innerHeight-8)y=r.top-h-6;tipEl.style.left=x+'px';tipEl.style.top=y+'px'}
document.addEventListener('pointerover',e=>{const t=e.target.closest&&e.target.closest('.info');if(t)showTip(t)});
document.addEventListener('pointerout',e=>{if(e.target.closest&&e.target.closest('.info'))tipEl.classList.remove('show')});
document.addEventListener('focusin',e=>{if(e.target.classList&&e.target.classList.contains('info'))showTip(e.target)});
document.addEventListener('focusout',e=>{if(e.target.classList&&e.target.classList.contains('info'))tipEl.classList.remove('show')});

/* ---------- side panel, full screen dock, timeline height ---------- */
function togglePanel(){setOpt('side',!SET.side);lastDrawRect='';setTimeout(drawRuler,50)}
$('#bPanel').addEventListener('click',togglePanel);
const dock=$('#dock');let dockT=null;
document.addEventListener('fullscreenchange',()=>{const fs=!!document.fullscreenElement;document.body.classList.toggle('fs',fs);dock.classList.remove('show');lastDrawRect='';setTimeout(drawRuler,60)});
document.addEventListener('pointermove',e=>{
  if(!document.body.classList.contains('fs'))return;
  const over=dock.contains(e.target)||e.clientY>innerHeight-70;
  if(over){clearTimeout(dockT);dockT=null;dock.classList.add('show')}
  else if(dock.classList.contains('show')&&!scrubbing&&!splitDrag&&!dockT)dockT=setTimeout(()=>{dockT=null;if(!scrubbing&&!$('#dlg').open)dock.classList.remove('show')},600);
});
let splitDrag=null;const split=$('#tlsplit');
split.addEventListener('pointerdown',e=>{split.setPointerCapture(e.pointerId);splitDrag={y:e.clientY,h:SET.th}});
split.addEventListener('pointermove',e=>{if(!splitDrag)return;SET.th=clamp(Math.round(splitDrag.h+(splitDrag.y-e.clientY)),36,220);syncUI()});
split.addEventListener('pointerup',()=>{if(splitDrag){splitDrag=null;saveSet();if(SC){renderTL();drawRuler()}}});

