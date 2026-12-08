/* ---------- ZIP ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(u){let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=CRC[(c^u[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
class ZipW{
  constructor(){this.parts=[];this.cd=[];this.off=0;this.n=0}
  add(name,blob,crc){
    const nb=new TextEncoder().encode(name),h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(12,0x21,true);h.setUint32(14,crc,true);h.setUint32(18,blob.size,true);h.setUint32(22,blob.size,true);h.setUint16(26,nb.length,true);
    this.parts.push(h.buffer,nb,blob);
    const c=new DataView(new ArrayBuffer(46));
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,0x21,true);c.setUint32(16,crc,true);c.setUint32(20,blob.size,true);c.setUint32(24,blob.size,true);c.setUint16(28,nb.length,true);c.setUint32(42,this.off,true);
    this.cd.push(c.buffer,nb);this.off+=30+nb.length+blob.size;this.n++;
  }
  blob(){const cs=this.cd.reduce((a,p)=>a+p.byteLength,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,this.n,true);e.setUint16(10,this.n,true);e.setUint32(12,cs,true);e.setUint32(16,this.off,true);
    return new Blob([...this.parts,...this.cd,e.buffer],{type:'application/zip'})}
}
async function readZip(file){
  const tail=Math.min(file.size,65557),tb=new DataView(await file.slice(file.size-tail).arrayBuffer());let e=-1;
  for(let i=tb.byteLength-22;i>=0;i--)if(tb.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw new Error('not a ZIP file');
  const n=tb.getUint16(e+10,true),cs=tb.getUint32(e+12,true),co=tb.getUint32(e+16,true);
  const cd=new DataView(await file.slice(co,co+cs).arrayBuffer()),dec=new TextDecoder(),map=new Map();let p=0;
  for(let k=0;k<n;k++){const m=cd.getUint16(p+10,true),cz=cd.getUint32(p+20,true),nl=cd.getUint16(p+28,true),xl=cd.getUint16(p+30,true),cl=cd.getUint16(p+32,true),lho=cd.getUint32(p+42,true);
    map.set(dec.decode(new Uint8Array(cd.buffer,cd.byteOffset+p+46,nl)),{m,cz,lho});p+=46+nl+xl+cl}
  return{names:[...map.keys()],async get(name){const en=map.get(name);if(!en)return null;
    const lh=new DataView(await file.slice(en.lho,en.lho+30).arrayBuffer()),st=en.lho+30+lh.getUint16(26,true)+lh.getUint16(28,true),raw=file.slice(st,st+en.cz);
    if(en.m===0)return raw;
    if(en.m===8&&window.DecompressionStream)return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    throw new Error('unsupported ZIP compression')}};
}

