const MIME = {js:'text/javascript; charset=utf-8', wasm:'application/wasm', zip:'application/zip', pck:'application/octet-stream', pak:'application/octet-stream'};

// Preserve the original file bytes and HTTP byte ranges without buffering a
// whole game archive in a Worker isolate.
export async function serveChunkedAsset(request, assets, file) {
  const url=new URL(request.url);
  let start=0,end=file.size-1;
  const range=request.headers.get('Range');
  if(range) {
    const match=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(!match || (!match[1]&&!match[2])) return unsatisfied(file.size);
    if(!match[1]) {
      const suffix=Number(match[2]);
      if(!Number.isSafeInteger(suffix)||suffix<=0) return unsatisfied(file.size);
      start=Math.max(0,file.size-suffix);
    } else {
      start=Number(match[1]);
      end=match[2]?Math.min(Number(match[2]),end):end;
    }
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=file.size) return unsatisfied(file.size);
  }
  const headers=new Headers({
    'Content-Type':MIME[url.pathname.split('.').pop()]||'application/octet-stream',
    'Content-Length':String(end-start+1),
    'Accept-Ranges':'bytes',
    'Cache-Control':'public, max-age=0, must-revalidate',
  });
  if(range) headers.set('Content-Range',`bytes ${start}-${end}/${file.size}`);
  if(request.method==='HEAD') return new Response(null,{status:range?206:200,headers});
  // Native pipeTo keeps bulk transfer out of JavaScript. Reading every network
  // buffer in a pull callback exceeds the Free Worker CPU budget on large WASM.
  const {readable,writable}=typeof FixedLengthStream==='function'
    ? new FixedLengthStream(end-start+1) : new TransformStream();
  async function pipe() {
    const first=Math.floor(start/file.chunkSize),last=Math.floor(end/file.chunkSize);
    for(let index=first;index<=last;index++) {
      const length=Math.min(file.chunkSize,file.size-index*file.chunkSize);
      const from=Math.max(0,start-index*file.chunkSize);
      const to=Math.min(length-1,end-index*file.chunkSize);
      const chunkUrl=new URL(file.parts[index],url);
      let response=await assets.fetch(new Request(chunkUrl,{headers:{Range:`bytes=${from}-${to}`,'Accept-Encoding':'identity'}}));
      if(!response.ok||!response.body) throw new Error(`Game payload chunk unavailable (${response.status})`);
      if(response.status===200 && (from!==0||to!==length-1) && globalThis.caches?.default) {
        // Some asset edges ignore Range. Skipping megabytes in JavaScript
        // exhausts the Free Worker CPU budget and resets the browser stream.
        // Cache a complete chunk using native streaming, then let Cache API
        // produce the byte slice without reading its prefix in JavaScript.
        const cacheUrl=new URL(chunkUrl);
        cacheUrl.searchParams.set('__asset_etag',response.headers.get('ETag')||String(file.size));
        const key=new Request(cacheUrl);
        const slice=new Request(cacheUrl,{headers:{Range:`bytes=${from}-${to}`}});
        let cached=await caches.default.match(slice);
        if(cached?.status===206) {
          await response.body.cancel();
        } else {
          const cacheHeaders=new Headers({'Content-Length':String(length),'Content-Type':'application/octet-stream','Cache-Control':'public, max-age=86400'});
          await caches.default.put(key,new Response(response.body,{headers:cacheHeaders}));
          cached=await caches.default.match(slice);
        }
        if(!cached||cached.status!==206)throw new Error('Native asset range unavailable');
        response=cached;
      }
      if(response.status===206 || (from===0&&to===length-1)) {
        await response.body.pipeTo(writable,{preventClose:true});
        continue;
      }
      // Static assets implement Range. Also handle a full-body response safely.
      let skip=response.status===206?0:from,remaining=to-from+1;
      const reader=response.body.getReader();
      const writer=writable.getWriter();
      try {
        while(remaining>0) {
          const {value,done}=await reader.read();
          if(done) throw new Error('Game payload chunk ended early');
          if(skip>=value.byteLength) {skip-=value.byteLength;continue;}
          const data=value.subarray(skip,Math.min(value.byteLength,skip+remaining));
          skip=0;remaining-=data.byteLength;
          if(data.byteLength) await writer.write(data);
        }
      } finally {await reader.cancel();writer.releaseLock();}
    }
    const writer=writable.getWriter();
    try {await writer.close();}finally {writer.releaseLock();}
  }
  void pipe().catch(async error=>{
    try {await writable.abort(error);}catch{}
  });
  return new Response(readable,{status:range?206:200,headers});
}

function unsatisfied(size) {
  return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`,'Accept-Ranges':'bytes'}});
}
