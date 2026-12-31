/* ---------- MP4 / MOV muxer (H.264 + AAC) ---------- */
const TE=new TextEncoder();
const u8=(...b)=>new Uint8Array(b);
const u16=n=>u8(n>>8&255,n&255);
const u32=n=>u8(n>>>24&255,n>>>16&255,n>>>8&255,n&255);
const cc4=s=>TE.encode(s);
function cat(parts){parts=parts.flat(Infinity);let n=0;for(const p of parts)n+=p.length;const o=new Uint8Array(n);let q=0;for(const p of parts){o.set(p,q);q+=p.length}return o}
const box=(t,...p)=>{const b=cat(p);return cat([u32(b.length+8),cc4(t),b])};
const fbox=(t,v,f,...p)=>box(t,u8(v,f>>16&255,f>>8&255,f&255),...p);
const MATRIX=[0x10000,0,0,0,0x10000,0,0,0,0x40000000].map(u32);
const desc=(tag,...p)=>{const b=cat(p);return cat([u8(tag,b.length),b])};
function runs(arr){const r=[];for(const d of arr){if(r.length&&r[r.length-1][1]===d)r[r.length-1][0]++;else r.push([1,d])}return r}
function stblBox(o){
  return box('stbl',fbox('stsd',0,0,u32(1),o.entry),
    fbox('stts',0,0,u32(o.stts.length),o.stts.map(([c,d])=>[u32(c),u32(d)])),
    o.ctts?fbox('ctts',0,0,u32(o.ctts.length),o.ctts.map(([c,d])=>[u32(c),u32(d)])):[],
    o.keys?fbox('stss',0,0,u32(o.keys.length),o.keys.map(u32)):[],
    fbox('stsc',0,0,u32(o.stsc.length),o.stsc.map(e=>e.map(u32))),
    o.size?fbox('stsz',0,0,u32(o.size),u32(o.count)):fbox('stsz',0,0,u32(0),u32(o.sizes.length),o.sizes.map(u32)),
    fbox('stco',0,0,u32(o.offs.length),o.offs.map(u32)));
}
function trak(id,vid,ts,mediaDur,movDur,w,h,stbl,mov,mediaStart=0){
  return box('trak',
    fbox('tkhd',0,3,u32(0),u32(0),u32(id),u32(0),u32(movDur),new Uint8Array(8),u16(0),u16(0),u16(vid?0:0x100),u16(0),MATRIX,u32(vid?w*65536:0),u32(vid?h*65536:0)),
    box('edts',fbox('elst',0,0,u32(1),u32(movDur),u32(mediaStart),u32(0x10000))),
    box('mdia',
      fbox('mdhd',0,0,u32(0),u32(0),u32(ts),u32(mediaDur),u16(0x55c4),u16(0)),
      fbox('hdlr',0,0,mov?cc4('mhlr'):u32(0),cc4(vid?'vide':'soun'),new Uint8Array(12),TE.encode((vid?'VideoHandler':'SoundHandler')+'\0')),
      box('minf',vid?fbox('vmhd',0,1,new Uint8Array(8)):fbox('smhd',0,0,u16(0),u16(0)),
        mov?fbox('hdlr',0,0,cc4('dhlr'),cc4('alis'),new Uint8Array(12),TE.encode('DataHandler\0')):[],
        box('dinf',fbox('dref',0,0,u32(1),fbox('url ',0,1))),stbl)));
}
const audioEntry=(type,ch,sr,...extra)=>box(type,new Uint8Array(6),u16(1),new Uint8Array(8),u16(ch),u16(16),u16(0),u16(0),u32(sr*65536),...extra);
function audioTrackParts(a){
  const n=a.chunks.length;
  if(a.kind==='pcm'){const F=a.chunkFrames,last=a.chunks[n-1].frames,stsc=[[1,F,1]];if(n>1&&last!==F)stsc.push([n,last,1]);else if(n===1)stsc[0][1]=last;
    return{entry:audioEntry('sowt',a.ch,a.sr),stts:[[a.frames,1]],stsc,size:a.ch*2,count:a.frames,dur:a.frames}}
  const durs=a.chunks.map(c=>c.dur),stts=runs(durs),dur=durs.reduce((x,y)=>x+y,0);
  let entry;
  if(a.kind==='aac'){const FI=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000].indexOf(a.sr);
    const asc=a.asc||u8((2<<3)|(FI>>1),((FI&1)<<7)|(a.ch<<3));
    entry=audioEntry('mp4a',a.ch,a.sr,fbox('esds',0,0,desc(3,u16(0),u8(0),desc(4,u8(0x40,0x15,0,0,0),u32(a.bitrate),u32(a.bitrate),desc(5,asc)),desc(6,u8(2)))))}
  else entry=audioEntry('Opus',a.ch,a.sr,box('dOps',u8(0,a.ch),u16(a.preskip),u32(48000),u16(0),u8(0)));
  return{entry,stts,stsc:[[1,1,1]],sizes:a.chunks.map(c=>c.data.length),dur};
}
function muxMovie({mov,w,h,fps,avcC,v,a}){
  const vts=fps*1000,vDur=v.length*1000,movV=Math.round(v.length/fps*1000);
  const avc1=box('avc1',new Uint8Array(6),u16(1),u16(0),u16(0),new Uint8Array(12),u16(w),u16(h),u32(0x480000),u32(0x480000),u32(0),u16(1),new Uint8Array(32),u16(0x18),u16(0xffff),box('avcC',avcC),box('pasp',u32(1),u32(1)),box('colr',cc4(mov?'nclc':'nclx'),u16(1),u16(1),u16(1),mov?[]:new Uint8Array([0])),
    box('btrt',u32(0),u32(Math.round(Math.max(...v.map(c=>c.data.length))*8*fps)),u32(Math.round(v.reduce((x,c)=>x+c.data.length,0)*8*fps/Math.max(1,v.length)))));
  const pi=v.map((c,i)=>c.ts==null?i:Math.round(c.ts*fps/1e6)),shift=Math.max(0,...pi.map((p,i)=>i-p));
  const ctts=pi.some((p,i)=>p!==i)?runs(pi.map((p,i)=>(p-i+shift)*1000)):null;
  const keys=[];v.forEach((c,i)=>{if(c.key)keys.push(i+1)});
  const ap=a?audioTrackParts(a):null,movA=a?Math.round(ap.dur/a.sr*1000):0,movDur=Math.max(movV,movA);
  const ftyp=mov?box('ftyp',cc4('qt  '),u32(0x20050300),cc4('qt  ')):box('ftyp',cc4('isom'),u32(0x200),cc4('isom'),cc4('iso2'),cc4('avc1'),cc4('mp41'),cc4('mp42'));
  const build=(vOff,aOff)=>box('moov',
    fbox('mvhd',0,0,u32(0),u32(0),u32(1000),u32(movDur),u32(0x10000),u16(0x100),new Uint8Array(10),MATRIX,new Uint8Array(24),u32(a?3:2)),
    trak(1,true,vts,vDur,movV,w,h,stblBox({entry:avc1,stts:[[v.length,1000]],ctts,keys,stsc:[[1,1,1]],sizes:v.map(c=>c.data.length),offs:vOff}),mov,shift*1000),
    a?trak(2,false,a.sr,ap.dur,movA,0,0,stblBox({...ap,offs:aOff}),mov):[]);
  const moovLen=build(v.map(()=>0),a?a.chunks.map(()=>0):[]).length;
  let off=ftyp.length+moovLen+8;const vOff=v.map(c=>{const o=off;off+=c.data.length;return o});const aOff=a?a.chunks.map(c=>{const o=off;off+=c.data.length;return o}):[];
  if(off>0xFFFFFFFF)throw new Error('the movie is larger than 4 GB — export a shorter range or a smaller size');
  return new Blob([ftyp,build(vOff,aOff),u32(off-ftyp.length-moovLen),cc4('mdat'),...v.map(c=>c.data),...(a?a.chunks.map(c=>c.data):[])],{type:mov?'video/quicktime':'video/mp4'});
}
async function pickVideoConfig(w,h,fps,bitrate){
  if(!window.VideoEncoder)return null;
  const big=w*h>1920*1088;
  const cands=big?['avc1.640033','avc1.4D0033','avc1.640034','avc1.42E033']:['avc1.640028','avc1.4D0028','avc1.42E028','avc1.42E01F','avc1.640033'];
  for(const codec of cands){const cfg={codec,width:w,height:h,bitrate,framerate:fps,avc:{format:'avc'}};
    try{const s=await VideoEncoder.isConfigSupported(cfg);if(s.supported)return cfg}catch(e){}}
  return null;
}
async function audioSupported(codec,ch){if(!window.AudioEncoder)return false;try{return(await AudioEncoder.isConfigSupported({codec,sampleRate:48000,numberOfChannels:ch,bitrate:codec==='opus'?128000:192000})).supported}catch(e){return false}}
async function encodeAudio(start,dur,mov){
  if(!A.buf)return null;
  const sr=48000,ch=Math.min(2,A.buf.numberOfChannels);
  const n=Math.max(1,Math.ceil(dur*sr)),oc=new OfflineAudioContext(ch,n,sr),src=oc.createBufferSource();src.buffer=A.buf;src.connect(oc.destination);
  const s0=start-(SC.audioOffset||0);if(s0>=0){if(s0<A.buf.duration)src.start(0,s0)}else src.start(-s0,0);
  const buf=await oc.startRendering();
  let kind=await audioSupported('mp4a.40.2',ch)?'aac':mov?'pcm':(await audioSupported('opus',ch)?'opus':null);
  if(!kind)return null;
  if(kind==='pcm'){const F=24000,chunks=[];
    for(let i=0;i<n;i+=F){const k=Math.min(F,n-i),d=new DataView(new ArrayBuffer(k*ch*2));
      for(let j=0;j<k;j++)for(let c=0;c<ch;c++){const v=clamp(buf.getChannelData(c)[i+j],-1,1);d.setInt16((j*ch+c)*2,v<0?v*32768:v*32767,true)}
      chunks.push({data:new Uint8Array(d.buffer),frames:k})}
    return{kind,sr,ch,chunks,frames:n,chunkFrames:F};}
  const bitrate=kind==='opus'?128000:192000,chunks=[];let descr=null,err=null;
  const enc=new AudioEncoder({output:(c,m)=>{const d=new Uint8Array(c.byteLength);c.copyTo(d);chunks.push({data:d,dur:Math.round((c.duration||(kind==='aac'?1024/sr*1e6:20000))*sr/1e6)});
      if(m&&m.decoderConfig&&m.decoderConfig.description&&!descr){const ds=m.decoderConfig.description;descr=new Uint8Array(ds.buffer?ds.buffer.slice(ds.byteOffset||0,(ds.byteOffset||0)+ds.byteLength):ds)}},error:e=>err=e});
  enc.configure({codec:kind==='aac'?'mp4a.40.2':'opus',sampleRate:sr,numberOfChannels:ch,bitrate});
  for(let i=0;i<n;i+=960){const k=Math.min(960,n-i),data=new Float32Array(k*ch);for(let c=0;c<ch;c++)data.set(buf.getChannelData(c).subarray(i,i+k),c*k);
    const ad=new AudioData({format:'f32-planar',sampleRate:sr,numberOfFrames:k,numberOfChannels:ch,timestamp:Math.round(i*1e6/sr),data});enc.encode(ad);ad.close()}
  await enc.flush();enc.close();if(err)throw err;
  if(kind==='aac'){chunks.forEach(c=>c.dur=1024);return{kind,sr,ch,chunks,bitrate,asc:descr&&descr.length<=5?descr:null}}
  let preskip=312;if(descr&&descr.length>=12&&String.fromCharCode(...descr.slice(0,8))==='OpusHead')preskip=descr[10]|(descr[11]<<8);
  return{kind,sr,ch,chunks,bitrate,preskip};
}
async function doVideo(o){
  const n=len();
  const fps=clamp(Math.round(o.fps)||SC.fps,1,60),mov=o.type==='mov';
  let a=0,b=n-1;if(o.range==='io'){[a,b]=ioFrames()}
  /* any size but As shot gives the project's frame: its shape, cropped like the project frame on the picture */
  const fd=await framesDims(a,b);let W=fd.w,H=fd.h;const prj=!!PR&&o.size!=='0';const tgt=o.size==='proj'?0:+o.size;
  if(prj){const [pw,ph]=resWH(PR.res);if(tgt){H=tgt;W=tgt*pw/ph}else{W=pw;H=ph}}else if(tgt&&H!==tgt){W=W*tgt/H;H=tgt}
  W=Math.max(2,2*Math.round(W/2));H=Math.max(2,2*Math.round(H/2));
  const list=[];for(let i=a;i<=b;i++)for(let r=0;r<SC.frames[i].hold;r++)list.push(SC.frames[i].id);
  const bitrate=Math.round(clamp(W*H*Math.max(fps,12)*(+o.q),1e6,80e6));
  const cfg=await pickVideoConfig(W,H,fps,bitrate),gains=o.deflick?await flickerGains():null;
  if(!cfg)return toast(`This browser has no H.264 encoder for ${W}×${H}. Try a smaller size or update Chrome/Edge.`,7000);
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');g.imageSmoothingQuality='high';
  const chunks=[];let avcC=null,err=null;
  const enc=new VideoEncoder({output:(c,m)=>{const d=new Uint8Array(c.byteLength);c.copyTo(d);chunks.push({data:d,key:c.type==='key',ts:c.timestamp});
      if(m&&m.decoderConfig&&m.decoderConfig.description&&!avcC){const ds=m.decoderConfig.description;avcC=new Uint8Array(ds.buffer?ds.buffer.slice(ds.byteOffset,ds.byteOffset+ds.byteLength):ds)}},
    error:e=>err=e});
  try{
    enc.configure(cfg);
    let lastId=null,yuv=null;const gop=Math.max(1,fps*2);
    for(let i=0;i<list.length;i++){
      if(cancelFlag)throw new Error('cancelled');if(err)throw err;
      setBusy(`Encoding frame ${i+1} of ${list.length}`,i/list.length*.95,true);
      if(list[i]!==lastId){const r=await frameRec(list[i]);const bmp=await createImageBitmap(r.png);g.fillStyle='#000';g.fillRect(0,0,W,H);(prj?cover:contain)(g,bmp,{x:0,y:0,w:W,h:H},o.stab?stCur(SC.frames.find(f=>f.id===list[i])):null);bmp.close();lastId=list[i];
        {const im=g.getImageData(0,0,W,H);if(gains)applyGain(im.data,gains.get(list[i]));yuv=rgbaToI420(im.data,W,H,yuv)}}
      const vf=new VideoFrame(yuv,{format:'I420',codedWidth:W,codedHeight:H,timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps),
        colorSpace:{primaries:'bt709',transfer:'bt709',matrix:'bt709',fullRange:false}});
      enc.encode(vf,{keyFrame:i%gop===0});vf.close();
      while(enc.encodeQueueSize>6)await sleep(4);
    }
    await enc.flush();enc.close();if(err)throw err;
    if(!avcC)throw new Error('the encoder gave no stream header');
    let au=null;
    if(o.audio&&A.buf){setBusy('Encoding audio…',.96,false);au=await encodeAudio(exAt(a)/SC.fps,list.length/fps,mov);if(!au)toast('This browser has no audio encoder — the movie is exported without sound',6000);
      else if(au.kind==='opus')toast('No AAC encoder in this browser, so the MP4 sound is Opus. VLC and browsers play it, but After Effects and Premiere do not — for editing, export MOV (its sound is uncompressed PCM).',10000)}
    setBusy('Writing file…',.99,false);
    const blob=muxMovie({mov,w:W,h:H,fps,avcC,v:chunks,a:au});
    const fname=`${o.prefix}${o.vtag||''}.${mov?'mov':'mp4'}`,msg=`Done: ${list.length} frames, ${(list.length/fps).toFixed(1)} s, ${(blob.size/1048576).toFixed(1)} MB`;
    if(o.to){let nm=fname;for(let k=2;await expDest.exists(o.to,nm);k++)nm=fname.replace(/(\.\w+)$/,`_${k}$1`);await expDest.write(o.to,nm,blob);expDest.done(o.to,msg+' · '+nm)}
    else{download(blob,fname);toast(msg,5000)}
  }catch(e){try{enc.close()}catch(x){}if(e.message!=='cancelled')toast('Video export error: '+e.message,6000);else toast('Export cancelled')}
  finally{hideBusy()}
}
/* standard video levels for editors: BT.709, limited range (16–235), 4:2:0 */
function rgbaToI420(px,W,H,out){
  const ys=W*H,cs=(W>>1)*(H>>1);out=out&&out.length===ys+2*cs?out:new Uint8Array(ys+2*cs);
  for(let i=0,j=0;i<ys;i++,j+=4)out[i]=(16+(px[j]*46.559+px[j+1]*156.629+px[j+2]*15.812)/255+.5)|0;
  const cw=W>>1;let u=ys,v=ys+cs;
  for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2,u++,v++){
    const a=(y*W+x)*4,b=a+4,c=a+W*4,d=c+4;
    const r=px[a]+px[b]+px[c]+px[d],gg=px[a+1]+px[b+1]+px[c+1]+px[d+1],bb=px[a+2]+px[b+2]+px[c+2]+px[d+2];
    out[u]=(128+(-25.669*r-86.331*gg+112*bb)/1020+.5)|0;
    out[v]=(128+(112*r-101.73*gg-10.27*bb)/1020+.5)|0}
  return out}
async function framesDims(a=0,b=len()-1){
  const seen=new Set();let w=0,h=0,mixed=false;
  for(let i=a;i<=b;i++){const id=SC.frames[i].id;if(seen.has(id))continue;seen.add(id);
    const r=await DB.get('blobs',id);if(!r||!r.w)continue;if(w&&(r.w!==w||r.h!==h))mixed=true;if(r.w*r.h>w*h){w=r.w;h=r.h}}
  if(!w){w=SC.w||1920;h=SC.h||1080}
  return{w,h,mixed};
}
/* export names: Project_Scene_01_0001.png, Project_Scene_01_v01.mp4 — the scene always by its name as written in the scene list
   (characters a file name cannot hold become _); the user renames the scene to change it */
/* export name from the pattern in Preferences: {project} {scene} {date}; spaces become _ */
function expBase(){const n=projScenes().indexOf(SC)+1,nm=(SC&&SC.name||'').trim(),pat=(SET.expPat||'').trim()||'{project}_{scene}',d=new Date();
  const v={project:safeName(PR?PR.name:'Cranimator'),scene:nm?safeName(nm):'sc'+String(Math.max(1,n)).padStart(2,'0'),date:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
  return safeName(pat.replace(/\{(project|scene|date)\}/gi,(m,k)=>v[k.toLowerCase()])).replace(/\s+/g,'_')||'export'}
const expKey=o=>safeName((o.prefix||'').trim()||expBase())+'|'+(o.type==='png'?'png':'video');
function nextExpVer(o,peek){SC.expV=SC.expV||{};const k=expKey(o),v=(SC.expV[k]||0)+1;if(!peek){SC.expV[k]=v;saveScene()}return '_v'+String(v).padStart(2,'0')}
function expPreview(o){const b=safeName((o.prefix||'').trim()||expBase()),vt=o.ver?nextExpVer(o,true):'';
  if(o.type!=='png')return `${b}${vt}.${o.type}`;
  const f=`${b}${vt}_${String(Math.max(0,Math.round(o.start)||0)).padStart(clamp(Math.round(o.pad)||4,1,8),'0')}.png`;
  return o.dest==='zip'&&!window.expDest?`${b}${vt}.zip → ${f} …`:(vt?`folder ${b}${vt} → ${f} …`:`${f} …`)}
async function exportMenu(){
  const n=len();if(!n)return toast('No frames in this scene');
  const fd=await framesDims();if(fd.w&&(SC.w!==fd.w||SC.h!==fd.h)){SC.w=fd.w;SC.h=fd.h;saveScene()}
  const up=t=>fd.h<t?' (upscaled)':'';const pshape='';
  const hasFS=!!window.showDirectoryPicker,hasV=!!window.VideoEncoder,io=hasIn()||hasOut(),E=SET.exp||{},V=['mp4','mov'];
  $('#dlg').classList.add('exp');$('#dlg').addEventListener('close',()=>$('#dlg').classList.remove('exp'),{once:true});
  const o=await ask('Export',[
    {name:'type',label:'Export as',type:'select',value:E.type||'png',options:[['png','PNG image sequence'],['mp4','MP4 video (H.264)',!hasV],['mov','MOV video (H.264, QuickTime)',!hasV]]},
    {name:'range',label:'Range',type:'select',value:io?(E.range||'all'):'all',options:[['all',`All frames (${n})`],['io','In to Out',!io]]},
    {name:'prefix',label:'File name',value:expBase()},
    {name:'ver',label:'Save each export as a new version (_v01, _v02 …) — never replace earlier ones',type:'checkbox',value:E.ver??true},
    {name:'start',label:'Start number',type:'number',value:E.start??1,min:0,when:['png']},
    {name:'pad',label:'Digits in number',type:'number',value:E.pad??4,min:1,max:8,when:['png']},
    {name:'expand',label:'Write held frames (×2, ×3…) as separate files',type:'checkbox',value:E.expand??true,when:['png']},
    ...(window.expDest?[{name:'to',label:'Save to',type:'path',value:expDest.get(),browse:expDest.pick,when:['png','mp4','mov']}]
      :[{name:'dest',label:'Destination',type:'select',value:E.dest||'dir',when:['png'],options:[['dir','A folder on this computer',!hasFS],['zip','ZIP archive (download)']]}]),
    {name:'psize',label:'Size',type:'select',value:PR&&E.psize!=='0'?'proj':'0',when:['png'],options:[['proj',`Project — ${PR?PR.res.replace('x','×'):''}`,!PR],['0',`As shot (${fd.w}×${fd.h})`]]},
    {type:'note',when:['png'],desc:true,text:'PNGs are lossless.'+(hasFS||window.expDest?'':' Writing straight to a folder needs Chrome or Edge; here you will get a ZIP.')},
    {name:'size',label:'Size',type:'select',value:PR?(E.size||'proj'):(E.size&&E.size!=='proj'?E.size:'0'),when:V,options:[['proj',`Project — ${PR?PR.res.replace('x','×'):''}`,!PR],['0',`As shot (${fd.w}×${fd.h})`],['2160','4K (2160 high)'+up(2160)+pshape],['1440','1440 high'+up(1440)+pshape],['1080','1080 high'+up(1080)+pshape],['720','720 high'+up(720)+pshape],['480','480 high'+pshape]]},
    {name:'q',label:'Quality',type:'select',value:E.q||'0.3',when:V,options:[['0.3','High'],['0.15','Medium'],['0.07','Small file']]},
    {name:'fps',label:'Frame rate',type:'number',value:SC.fps,min:1,max:60,when:V},
    {name:'audio',label:'Include the audio track',type:'checkbox',value:!!A.buf,disabled:!A.buf,when:V},
    ...(stabReady()?[{name:'stab',label:'Apply stabilization (registration marks)',type:'checkbox',value:SET.stabOn}]:[]),
    {name:'deflick',label:'Reduce flicker (even out brightness between shots)',type:'checkbox',value:!!SET.deflick},
    {type:'note',live:v=>'Result: '+expPreview(v)},
    {type:'note',when:V,desc:true,text:'Holds are kept: a frame held ×2 lasts two frames. Guides, drawing and reference layers are not included.'+(hasV?'':' Video export needs Chrome or Edge 94+.')}
  ],'Export');
  if(!o)return;
  SET.exp={type:o.type,range:o.range,start:o.start,pad:o.pad,expand:o.expand,dest:o.dest||E.dest,size:o.size,psize:o.psize,q:o.q,ver:o.ver};saveSet();
  if(window.expDest){o.to=await expDest.check(o.to);if(!o.to)return}
  o.prefix=safeName(o.prefix.trim()||expBase());o.vtag=o.ver?nextExpVer(o):'';
  if(o.type==='png')return doPNG(o);return doVideo(o);
}
$('#bExport').addEventListener('click',exportMenu);

