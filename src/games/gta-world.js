export async function loadInstalledGTAWorld(FS, {base,fetcher=fetch,cryptoAPI=globalThis.crypto,onProgress=()=>{},concurrency=3}) {
  const root=new URL('./',base);
  const response=await fetcher(new URL('zaply-world.json',root));
  if(!response.ok)throw Error('GTA 게임 파일 목록을 읽지 못했습니다. ('+response.status+')');
  const manifest=await response.json();
  if(manifest.version!==1||!Array.isArray(manifest.chunks)||!Number.isSafeInteger(manifest.files)||manifest.files<1)throw Error('GTA 게임 파일 목록이 올바르지 않습니다.');
  let completed=0,loaded=0,cursor=0,failure;
  const directories=new Set();
  const mkdir=path=>{if(!directories.has(path)){FS.mkdirTree(path);directories.add(path);}};
  const aliases=[];
  const install=async chunk=>{
    if(!/^zaply-world\/world-[0-9]{3}\.zpw$/.test(chunk.file))throw Error('잘못된 GTA 설치 파일 경로입니다.');
    const file=await fetcher(new URL(chunk.file,root));
    if(!file.ok)throw Error('GTA 게임 파일 로딩 실패: '+chunk.file+' ('+file.status+')');
    const packed=new Uint8Array(await file.arrayBuffer());
    if(packed.length!==chunk.bytes)throw Error('GTA 파일이 불완전합니다: '+chunk.file);
    const digest=[...new Uint8Array(await cryptoAPI.subtle.digest('SHA-256',packed))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
    if(digest!==chunk.sha256)throw Error('GTA 파일 무결성 검사 실패: '+chunk.file);
    const bytes=new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if(bytes.length!==chunk.decodedBytes)throw Error('GTA 압축 파일 크기가 일치하지 않습니다.');
    for(const entry of chunk.entries){
      if(!entry.path.startsWith('/gta3-assets/local/')||entry.path.includes('..')||entry.path.includes('\\')||!Number.isSafeInteger(entry.offset)||!Number.isSafeInteger(entry.bytes)||entry.offset<0||entry.bytes<0||entry.offset+entry.bytes>bytes.length)throw Error('GTA 내부 파일 경로 또는 크기가 올바르지 않습니다.');
      if(failure)return;
      mkdir(entry.path.slice(0,entry.path.lastIndexOf('/')));
      FS.writeFile(entry.path,bytes.subarray(entry.offset,entry.offset+entry.bytes));
      if(entry.path.startsWith('/gta3-assets/local/models/gta3.img/'))aliases.push([entry.path,entry.path.replace('/models/gta3.img/','/models/')]);
      if(/\/anim\/cuts\.(img|dir)$/.test(entry.path))aliases.push([entry.path,entry.path.replace(/\/anim\/(.*)$/,(_,name)=>'/ANIM/'+name.toUpperCase())]);
      completed++;
    }
    loaded+=packed.length;onProgress({completed,total:manifest.files,loaded,bytes:manifest.bytes});
  };
  const worker=async()=>{while(!failure&&cursor<manifest.chunks.length){const chunk=manifest.chunks[cursor++];try{await install(chunk);}catch(error){failure=error;}}};
  await Promise.all(Array.from({length:Math.min(3,Math.max(1,Math.floor(concurrency)||1),manifest.chunks.length)},worker));
  if(failure)throw failure;
  if(typeof FS.symlink==='function')for(const [target,path] of aliases){
    mkdir(path.slice(0,path.lastIndexOf('/')));
    if(!FS.analyzePath?.(path).exists)FS.symlink(target,path);
  }
  if(completed!==manifest.files)throw Error('GTA 게임 파일 설치 수가 일치하지 않습니다.');
  return {files:completed,bytes:loaded};
}

if(typeof window!=='undefined')window.loadZaplyGTAWorld=(module,options={})=>loadInstalledGTAWorld(module.FS,{base:document.baseURI,...options});
