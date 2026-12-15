import test from 'node:test';
import assert from 'node:assert/strict';
import {open,stat,readFile} from 'node:fs/promises';
import {openPack} from '../public/games/ports/skate-3/pack.js';
import {fixSkatePackSize} from '../scripts/fix-skate-pack.mjs';

test('Skate reads all installed ZIP directories using original sizes even when HEAD would report a gzip transfer length',async()=>{
 const original=globalThis.fetch;const requests=[];
 globalThis.fetch=async(url,options={})=>{
  requests.push(options);
  const file='public'+new URL(url).pathname;const size=(await stat(file)).size;
  if(options.method==='HEAD')return new Response(null,{headers:{'Content-Length':String(size-1000),'Content-Encoding':'gzip'}});
  const range=/^bytes=(\d+)-(\d+)$/.exec(options.headers.Range);assert.ok(range);
  const start=Number(range[1]),end=Number(range[2]);assert.ok(end<size);
  const bytes=Buffer.alloc(end-start+1);const handle=await open(file,'r');try{await handle.read(bytes,0,bytes.length,start);}finally{await handle.close();}
  return new Response(bytes,{status:206,headers:{'Content-Range':`bytes ${start}-${end}/${size}`,ETag:'test-original'}});
 };
 try{
  for(const [file,marker] of [['game-data.zip','assets/private/game.json'],['skate3-audio.zip','assets/private/audio/sounds.json'],['skate3-ui.zip','assets/private/frontend/buttons.json'],['skate3-dropper.zip','assets/private/dropper/catalog.json']]){
   const pack=await openPack('https://zaplyhub.web.app/games/ports/skate-3/'+file,null,marker);
   assert.ok(pack.entries.size>0,file);assert.ok((await pack.read(marker)).length>0,marker);
   assert.ok(pack.version.startsWith(String((await stat('public/games/ports/skate-3/'+file)).size)+'-'));
  }
  assert.ok(requests.every(request=>request.method!=='HEAD'));
 }finally{globalThis.fetch=original;}
});

test('Skate rejects an invalid range total before reading ZIP offsets',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>new Response('x',{status:206,headers:{'Content-Range':'bytes 0-0/invalid'}});
 try{await assert.rejects(openPack('https://example.invalid/game.zip'),/valid ZIP size/);}finally{globalThis.fetch=original;}
});

test('Skate vendor patch is repeatable and removes HEAD size assumptions',async()=>{
 const source=await readFile('public/games/ports/skate-3/pack.js','utf8');const fixed=fixSkatePackSize(source);assert.equal(fixSkatePackSize(fixed),fixed);assert.doesNotMatch(fixed,/method: 'HEAD'/);
});

test('Skate complete host startup resolves every declared split pack and mounts its boot data',async()=>{
 const originalFetch=globalThis.fetch,originalLocation=globalThis.location,originalStorage=globalThis.localStorage;
 const base='https://zaplyhub.web.app/games/ports/skate-3';const seen=new Set();
 globalThis.location={origin:'https://example.googleusercontent.com',search:''};
 globalThis.localStorage={getItem:key=>key==='skate3-source-origin'?base:null,length:0,setItem(){},removeItem(){}};
 globalThis.fetch=async(url,options={})=>{
  const file='public'+new URL(url).pathname;seen.add(new URL(url).pathname);
  if(options.headers?.Range){const match=/^bytes=(\d+)-(\d+)$/.exec(options.headers.Range);const start=Number(match[1]),end=Number(match[2]);const size=(await stat(file)).size;assert.ok(end<size);
   const bytes=Buffer.alloc(end-start+1);const handle=await open(file,'r');try{const result=await handle.read(bytes,0,bytes.length,start);assert.equal(result.bytesRead,bytes.length);}finally{await handle.close();}
   return new Response(bytes,{status:206,headers:{'Content-Range':`bytes ${start}-${end}/${size}`}});
  }
  return new Response(await readFile(file),{headers:{'Content-Type':'application/json'}});
 };
 try{
  const host=await import('../public/games/ports/skate-3/host.js?startup-test');
  const pack=await host.gamePack();assert.ok(pack.has('assets/private/game.json'));
  const parts=JSON.parse(new TextDecoder().decode(await pack.read('assets/private/pack-parts.json')));
  assert.equal(parts.length,6);for(const part of parts){assert.ok(pack.has(part.marker),part.file);assert.ok(seen.has('/games/ports/skate-3/'+part.file),part.file);}
  const summary=await host.installSummary();assert.equal(summary.ready,true,summary.error);assert.ok(summary.maps.length>0);
  const boot=await host.bootConfig(null,null,false,null,true);assert.ok(boot.mount.includes('assets/private/game.json'));assert.ok(boot.declared.some(name=>name.endsWith('.skate')));
  const mounted=await host.startBootPackage();assert.ok(mounted instanceof Map);for(const name of boot.mount)assert.ok(mounted.has(name),name);
  assert.ok(mounted.size>1000);
 }finally{globalThis.fetch=originalFetch;globalThis.location=originalLocation;globalThis.localStorage=originalStorage;}
});
