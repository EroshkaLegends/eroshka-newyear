// Minimal MP4 muxer: H.264 (AVCC samples) + optional AAC. Interleaved by 1 s chunks, moov first (faststart).
(function(g){
function u32(n){return [(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];}
function u16(n){return [(n>>>8)&255,n&255];}
function str(s){return Array.from(s).map(c=>c.charCodeAt(0));}
function cat(arrs){let n=0;for(const a of arrs)n+=a.length;const o=new Uint8Array(n);let p=0;for(const a of arrs){o.set(a,p);p+=a.length;}return o;}
function box(type,...kids){const body=cat(kids.map(k=>k instanceof Uint8Array?k:Uint8Array.from(k)));return cat([Uint8Array.from(u32(body.length+8)),Uint8Array.from(str(type)),body]);}
function full(type,ver,flags,...kids){return box(type,[ver,(flags>>16)&255,(flags>>8)&255,flags&255],...kids);}
function matrix(){return [].concat(u32(0x10000),u32(0),u32(0),u32(0),u32(0x10000),u32(0),u32(0),u32(0),u32(0x40000000));}
function stblCommon(samples,timescale,durs,chunks){
  // stts
  const stts=[];let i=0;while(i<durs.length){let j=i;while(j<durs.length&&durs[j]===durs[i])j++;stts.push([j-i,durs[i]]);i=j;}
  const sttsB=full('stts',0,0,u32(stts.length),...stts.map(e=>u32(e[0]).concat(u32(e[1]))));
  const stsz=full('stsz',0,0,u32(0),u32(samples.length),...samples.map(s=>u32(s.data.length)));
  // stsc
  const stsc=[];let prev=-1;chunks.forEach((c,ci)=>{if(c.n!==prev){stsc.push([ci+1,c.n,1]);prev=c.n;}});
  const stscB=full('stsc',0,0,u32(stsc.length),...stsc.map(e=>u32(e[0]).concat(u32(e[1]),u32(e[2]))));
  return {sttsB,stsz,stscB};
}
function mux(o){
  // o: {width,height,fps?, video:[{data,ts,dur,key}], avcC:Uint8Array, audio?:{frames:[{data,ts,dur}],sampleRate,channels,asc:Uint8Array}}
  const VT=90000;
  const vs=o.video, A=o.audio;
  const vdur=vs.map((s,i)=>Math.max(1,Math.round(((i+1<vs.length?vs[i+1].ts:s.ts+s.dur)-s.ts)*VT/1e6)));
  const vTotal=vdur.reduce((a,b)=>a+b,0);
  const movieMs=Math.round(vTotal*1000/VT);
  // chunking
  const chunks=[]; // {track:'v'|'a', start, n, bytes}
  function mk(track,arr){let i=0;while(i<arr.length){const sec=Math.floor(arr[i].ts/1e6);let j=i;while(j<arr.length&&Math.floor(arr[j].ts/1e6)===sec)j++;chunks.push({track,i,j,n:j-i,t:sec});i=j;}}
  mk('v',vs); if(A)mk('a',A.frames);
  chunks.sort((a,b)=>a.t-b.t||(a.track==='v'?-1:1));
  const vch=chunks.filter(c=>c.track==='v'), ach=chunks.filter(c=>c.track==='a');
  const ftyp=box('ftyp',str('isom'),u32(512),str('isom'),str('iso2'),str('avc1'),str('mp41'));
  function build(mdatStart){
    // offsets
    let pos=mdatStart; const voff=[],aoff=[];
    for(const c of chunks){const arr=c.track==='v'?vs:A.frames;let sz=0;for(let k=c.i;k<c.j;k++)sz+=arr[k].data.length;c.off=pos;(c.track==='v'?voff:aoff).push(pos);pos+=sz;}
    const vc=stblCommon(vs,VT,vdur,vch);
    const sync=[];vs.forEach((s,i)=>{if(s.key)sync.push(i+1);});
    const avc1=box('avc1',[0,0,0,0,0,0],u16(1),u16(0),u16(0),u32(0),u32(0),u32(0),u16(o.width),u16(o.height),u32(0x00480000),u32(0x00480000),u32(0),u16(1),new Array(32).fill(0),u16(0x18),u16(0xffff),box('avcC',o.avcC));
    const vstbl=box('stbl',full('stsd',0,0,u32(1),avc1),vc.sttsB,full('stss',0,0,u32(sync.length),...sync.map(u32)),vc.stscB,vc.stsz,full('stco',0,0,u32(voff.length),...voff.map(u32)));
    const vtrak=box('trak',
      full('tkhd',0,3,u32(0),u32(0),u32(1),u32(0),u32(movieMs),u32(0),u32(0),u16(0),u16(0),u16(0),u16(0),matrix(),u32(o.width<<16),u32(o.height<<16)),
      box('mdia',full('mdhd',0,0,u32(0),u32(0),u32(VT),u32(vTotal),u16(0x55c4),u16(0)),
        full('hdlr',0,0,u32(0),str('vide'),u32(0),u32(0),u32(0),str('VideoHandler'),[0]),
        box('minf',full('vmhd',0,1,u16(0),u16(0),u16(0),u16(0)),box('dinf',full('dref',0,0,u32(1),full('url ',0,1))),vstbl)));
    let atrak=new Uint8Array(0),nextId=2;
    if(A){
      const sr=A.sampleRate,spf=A.samplesPerFrame||1024,ad=A.frames.map(()=>spf),aTotal=ad.length*spf;
      const ac=stblCommon(A.frames,sr,ad,ach);
      const asc=Array.from(A.asc||[]);
      const esds=full('esds',0,0,[3,23+asc.length-2+0],u16(2),[0],[4,15+asc.length],[0x40,0x15],[0,0x30,0],u32(0),u32(0),[5,asc.length],asc,[6,1,2]);
      // fix lengths: ES_Descriptor len = 3 + (2+13+(2+asc)) + 3
      const dsi=2+asc.length, dcd=13+dsi, es=3+2+dcd+3;
      const esdsF=full('esds',0,0,[3,es],u16(2),[0],[4,dcd],[0x40,0x15],[0,0x30,0],u32(0),u32(0),[5,asc.length],asc,[6,1,2]);
      const mp4a=box('mp4a',[0,0,0,0,0,0],u16(1),u32(0),u32(0),u16(A.channels),u16(16),u16(0),u16(0),u32(sr<<16),esdsF);
      let entry=mp4a;
      if(A.opus){const h=A.asc,skip=h&&h.length>11?h[10]|(h[11]<<8):312;
        entry=box('Opus',[0,0,0,0,0,0],u16(1),u32(0),u32(0),u16(A.channels),u16(16),u16(0),u16(0),u32(sr<<16),box('dOps',[0,A.channels],u16(skip),u32(sr),u16(0),[0]));}
      const astbl=box('stbl',full('stsd',0,0,u32(1),entry),ac.sttsB,ac.stscB,ac.stsz,full('stco',0,0,u32(aoff.length),...aoff.map(u32)));
      atrak=box('trak',
        full('tkhd',0,3,u32(0),u32(0),u32(2),u32(0),u32(Math.round(aTotal*1000/sr)),u32(0),u32(0),u16(0),u16(0),u16(0x100),u16(0),matrix(),u32(0),u32(0)),
        box('mdia',full('mdhd',0,0,u32(0),u32(0),u32(sr),u32(aTotal),u16(0x55c4),u16(0)),
          full('hdlr',0,0,u32(0),str('soun'),u32(0),u32(0),u32(0),str('SoundHandler'),[0]),
          box('minf',full('smhd',0,0,u16(0),u16(0)),box('dinf',full('dref',0,0,u32(1),full('url ',0,1))),astbl)));
      nextId=3;
    }
    return box('moov',full('mvhd',0,0,u32(0),u32(0),u32(1000),u32(movieMs),u32(0x10000),u16(0x100),u16(0),u32(0),u32(0),matrix(),new Array(24).fill(0),u32(nextId)),vtrak,atrak);
  }
  let moov=build(0); const mdatStart=ftyp.length+moov.length+8; moov=build(mdatStart);
  let mdatSize=0;for(const c of chunks){const arr=c.track==='v'?vs:A.frames;for(let k=c.i;k<c.j;k++)mdatSize+=arr[k].data.length;}
  const parts=[ftyp,moov,Uint8Array.from([...u32(mdatSize+8),...str('mdat')])];
  for(const c of chunks){const arr=c.track==='v'?vs:A.frames;for(let k=c.i;k<c.j;k++)parts.push(arr[k].data);}
  return cat(parts);
}
g.Mp4Mux=mux; if(typeof module!=='undefined')module.exports=mux;
})(typeof window!=='undefined'?window:globalThis);
