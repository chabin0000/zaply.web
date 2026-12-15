import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { createInstalledGameDocument } from '../src/games/installed-document.js';
import { REMOTE_GAMES } from '../src/domain/console-catalog.js';
const parentOrigin='https://example-script.googleusercontent.com';
test('installed documents accept only owned resources and preserve srcdoc isolation',()=>{
 const options={id:'pes-6',entry:'/games/ports/pes-6/index.html',parentOrigin};
 const html=createInstalledGameDocument('<html><head><base href="https://foreign.invalid/"><script src="https://foreign.invalid/site.js"></script></head><body><script src="/engine.js"></script></body></html>',{...options,workers:{'worker.js':"const x='</script>';"}});
 assert.doesNotMatch(html,/foreign.invalid/);
 assert.match(html,/base href="https:\/\/zaply-access\.suhang-moa-2026\.workers\.dev\/games\/ports\/pes-6\//);
 assert.match(html,/src="https:\/\/zaply-access\.suhang-moa-2026\.workers\.dev\/games\/ports\/pes-6\/engine.js"/);
 assert.match(html,/frame-src 'none'/);assert.match(html,/\\u003c\/script>/);
 assert.throws(()=>createInstalledGameDocument('',{...options,id:'../pes-6'}));
 assert.throws(()=>createInstalledGameDocument('',{...options,entry:'/other/index.html'}));
 assert.throws(()=>createInstalledGameDocument('',{...options,parentOrigin:'null'}));
});
test('GAS inherited origin messages and resource rebasing work without page navigation',async()=>{
 const calls=[],messages=[],events={};
 class XHR{open(...args){calls.push(args[1]);}}
 class Worker{constructor(url){this.url=url;}addEventListener(){}}
 class Element{}
 const parent={postMessage:(data,target)=>messages.push({data,target})};
 const window={ZAPLY_INSTALLED_GAME:{id:'pes-6',base:'https://zaplyhub.web.app/games/ports/pes-6/',parentOrigin,workers:{}},fetch:async(url)=>{calls.push(String(url));return new Response('ok');},Worker,addEventListener:(key,fn)=>events[key]=fn};
 const context={window,parent,location:{origin:'null'},URL,Request,Response,Blob,XMLHttpRequest:XHR,HTMLScriptElement:Element,HTMLLinkElement:Element,HTMLImageElement:Element,document:{addEventListener(){}},console};
 vm.runInNewContext(await readFile('public/games/ports/shell.js','utf8'),context);
 await window.fetch('/game.pak');await window.fetch(parentOrigin+'/engine.js');
 assert.equal(calls[0],'https://zaplyhub.web.app/games/ports/pes-6/game.pak');
 assert.equal(calls[1],'https://zaplyhub.web.app/games/ports/pes-6/engine.js');
 assert.throws(()=>window.fetch('https://foreign.invalid/game.pak'));
 assert.throws(()=>window.fetch('../other/index.html'));
 events.DOMContentLoaded();assert.equal(messages[0].target,parentOrigin);
 await events.message({source:parent,origin:parentOrigin,data:{source:'zaply-shell',type:'prepare-exit',requestId:'exit-1'}});
 assert.equal(messages[1].data.type,'exit-ready');assert.equal(messages[1].data.requestId,'exit-1');
});
test('game exit waits for a native save that is already in flight and flushes the latest state',async()=>{
 const context = await saveRuntimeContext();
 const operations = [];
 const callbacks = [];
 const native = { syncfs(_mount, populate, done) { operations.push(populate); callbacks.push(done); } };
 const mount = { type: native };
 context.window.zaplyPortSaves.watchMount({ lookupPath: () => ({ node: { mount } }) }, '/saves');
 const sync = populate => new Promise((resolve, reject) => native.syncfs(mount, populate, error => error ? reject(error) : resolve()));
 const settle = () => new Promise(resolve => setImmediate(resolve));
 const load = sync(true);
 await settle(); callbacks.shift()(); await load;
 const inGameSave = sync(false);
 let ready = false;
 const flush = context.window.zaplyPortSaves.flush().then(() => { ready = true; });
 await settle();
 assert.deepEqual(operations, [true, false]); assert.equal(ready, false);
 callbacks.shift()(); await inGameSave; await settle();
 assert.deepEqual(operations, [true, false, false]); assert.equal(ready, false);
 callbacks.shift()(); await flush;
 assert.equal(ready, true);
});

test('a failed save restore prevents the empty in-memory filesystem from replacing stored data',async()=>{
 const context = await saveRuntimeContext();
 const operations = [];
 const failure = new Error('database unavailable');
 const native = { syncfs(_mount, populate, done) { operations.push(populate); done(populate ? failure : null); } };
 const mount = { type: native };
 context.window.zaplyPortSaves.watchMount({ lookupPath: () => ({ node: { mount } }) }, '/saves');
 const sync = populate => new Promise((resolve, reject) => native.syncfs(mount, populate, error => error ? reject(error) : resolve()));
 await assert.rejects(sync(true), failure);
 await assert.rejects(sync(false), failure);
 await assert.rejects(context.window.zaplyPortSaves.flush(), failure);
 assert.deepEqual(operations, [true]);
});

async function saveRuntimeContext() {
 const context = { window: { addEventListener() {} }, document: { addEventListener() {} }, setInterval() {} };
 vm.runInNewContext(await readFile('public/games/ports/save-runtime.js', 'utf8'), context);
 return context;
}

test('Minecraft 26.3 contains the complete verified offline resources and singleplayer',async()=>{
 const dir='public/games/ports/minecraft-26-3/';const metadata=JSON.parse(await readFile(dir+'metadata.json','utf8'));
 assert.equal(metadata.build.minecraftVersion,'26.3');assert.equal(metadata.build.features.singleplayer,true);
 for(const [name,entry] of Object.entries(metadata.resources)){
  const packed=await readFile(dir+'payload/'+name+'.zpb');assert.equal(packed.length,entry.stored,name);
  const decoded=entry.encoding==='gzip'?gunzipSync(packed):packed;assert.equal(decoded.length,entry.size,name);
  assert.equal(createHash('sha256').update(decoded).digest('hex'),entry.sha256,name);
 }
});
test('registered games have local entry files, real engines and owned game data',async()=>{
 for(const game of REMOTE_GAMES.filter(game=>game.mode==='installed'))assert.ok((await stat('public'+game.entry)).size>100,game.id);
 assert.equal((await readFile('public/games/ports/super-mario-64/game/sm64.us.f3dex2e.wasm')).subarray(0,4).toString('hex'),'0061736d');
 const pes=await readFile('public/games/ports/pes-6/game.pak');assert.equal(pes.subarray(0,8).toString(),'PES6PAK2');assert.equal(pes.length,352054197);
 assert.equal(gunzipSync(await readFile('public/games/ports/pes-6/PES6Recomp.wasm.gz')).subarray(0,4).toString('hex'),'0061736d');
 const context={window:{}};vm.runInNewContext(await readFile('public/games/ports/gta-iii/gta3sky/packages.js','utf8'),context);
 let total=0;for(const file of context.window.DATA_PACKAGE.chunks)total+=(await stat('public/games/ports/gta-iii/gta3sky/'+file)).size;
 assert.equal(total,context.window.DATA_PACKAGE.remote_package_size);
 assert.equal((await stat('public/games/ports/half-life/halva_en.zip')).size,214283501);
 assert.equal((await readFile('public/games/ports/skate-3/pkg/skate3rust_bg.wasm')).subarray(0,4).toString('hex'),'0061736d');
});
test('player uses internal documents and the foreign game proxy has been removed',async()=>{
 const player=await readFile('src/ui/console-library.js','utf8');assert.match(player,/frame.srcdoc=createInstalledGameDocument/);
 assert.doesNotMatch(player,/frame.src\s*=|allow-popups|allow-top-navigation|target="_blank"/);
 const worker=await readFile('worker/src/index.js','utf8');assert.doesNotMatch(worker,/handleGameRuntime|game-runtime.js/);assert.match(worker,/status: ?410/);
});

test('each online port can connect only to its assigned multiplayer endpoint',()=>{
 const documentFor = id => createInstalledGameDocument('<head></head>',{id,entry:`/games/ports/${id}/index.html`,parentOrigin});
 const minecraftSocket = 'wss://zaply-access.suhang-moa-2026.workers.dev/v1/minecraft/multiplayer';
 const amongUsSocket = 'wss://nostaligafun.pages.dev';
 const minecraft = documentFor('minecraft-26-3');
 const amongUs = documentFor('among-us');
 const offline = documentFor('pes-6');
 assert.match(minecraft,/connect-src[^;]*wss:\/\/zaply-access\./);
 assert.ok(!minecraft.includes(amongUsSocket));
 assert.match(amongUs,/connect-src[^;]*https:\/\/nostaligafun\.pages\.dev\/among wss:\/\/nostaligafun\.pages\.dev\/among;/);
 assert.ok(!amongUs.includes(minecraftSocket));
 assert.doesNotMatch(offline,/connect-src[^;]*wss:/);
});
