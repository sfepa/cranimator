/* ---------- reduce flicker: even out the brightness and colour of neighbouring shots ---------- */
const FLK={means:new Map(),gain:new Map(),key:''};
async function frameMean(id){let m=FLK.means.get(id);if(m)return m;const r=await DB.get('blobs',id);if(!r||!r.thumb)return null;
  const b=await createImageBitmap(r.thumb),c=document.createElement('canvas');c.width=32;c.height=18;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(b,0,0,32,18);b.close();
  const d=g.getImageData(0,0,32,18).data;let R=0,G=0,B=0;for(let i=0;i<d.length;i+=4){R+=d[i];G+=d[i+1];B+=d[i+2]}const n=d.length/4;m=[R/n,G/n,B/n];FLK.means.set(id,m);return m}
/* each shot is brought to the average of the 3 shots on either side: slow light changes stay, shot-to-shot jumps go */
async function flickerGains(sc=SC){const ids=[];for(const f of sc.frames)if(ids[ids.length-1]!==f.id)ids.push(f.id);
  const M=[];for(const id of ids)M.push(await frameMean(id));const out=new Map(),W=3;
  for(let i=0;i<ids.length;i++){const m=M[i];if(!m)continue;const s=[0,0,0];let n=0;
    for(let j=Math.max(0,i-W);j<=Math.min(ids.length-1,i+W);j++)if(M[j]){for(let c=0;c<3;c++)s[c]+=M[j][c];n++}
    out.set(ids[i],[0,1,2].map(c=>clamp((s[c]/n+.5)/(m[c]+.5),.75,1.33)))}
  return out}
function applyGain(d,gn){if(!gn)return;const [a,b,c]=gn;for(let i=0;i<d.length;i+=4){d[i]*=a;d[i+1]*=b;d[i+2]*=c}}
const lumaGain=gn=>gn?gn[0]*.299+gn[1]*.587+gn[2]*.114:1;
/* preview: keep the gains up to date while the option is on */
setInterval(async()=>{if(!SET.deflick||!SC||FLK.busy)return;const k=SC.id+'|'+SC.frames.map(f=>f.id).join(',');if(k===FLK.key)return;
  FLK.busy=true;try{FLK.gain=await flickerGains();FLK.key=k}catch(e){}FLK.busy=false},700);
