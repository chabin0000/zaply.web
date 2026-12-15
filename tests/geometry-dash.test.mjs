import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {brotliDecompressSync} from 'node:zlib';import vm from 'node:vm';
import {getRemoteGame,CONSOLE_ENTRIES,orderedConsoleEntries} from '../src/domain/console-catalog.js';
import {PATCH_GAMES,PATCH_VERSION} from '../src/services/patch-notes.js';
import {createInstalledGameDocument} from '../src/games/installed-document.js';
import {GEOMETRY_DASH_ONLINE_PATH,handleGeometryDashOnline} from '../worker/src/geometry-dash-online.js';
const root='public/games/ports/geometry-dash/';
test('Geometry Dash is installed inside the console and announced in a new patch version',()=>{
 const game=getRemoteGame('/play/geometry-dash');assert.equal(game.mode,'installed');assert.equal(game.entry,'/'+root.replace('public/','')+'index.html');assert.ok(CONSOLE_ENTRIES.find(g=>g.id===game.id).cover.endsWith('-square.png'));assert.ok(PATCH_GAMES.some(g=>g.id===game.id));assert.match(PATCH_VERSION,/geometry-dash/);
});
test('engine decompresses to valid WebAssembly and all thirteen data segments exist',async()=>{
 const wasm=brotliDecompressSync(await fs.readFile(root+'gd_web.wasm.br'));assert.ok(WebAssembly.validate(wasm));
 for(let i=1;i<=13;i++)assert.ok((await fs.stat(root+'gd_web.data.br.part'+i)).size>6000000);
 const html=await fs.readFile(root+'index.html','utf8');const installed=createInstalledGameDocument(html,{id:'geometry-dash',entry:'/games/ports/geometry-dash/index.html',parentOrigin:'https://script.google.com'});assert.match(installed,/<base href="https:\/\/zaply-access\.suhang-moa-2026\.workers\.dev\/games\/ports\/geometry-dash\//);assert.doesNotMatch(html,/cdn\.jsdelivr\.net/);assert.match(html,/downloadAndDecompress\("gd_web.data.br", 13/);assert.match(installed,/frame-src 'none'/);
 assert.match(installed, /src="gd-online.js"/);
});

test('the installed engine directs wrapped level requests to its own asset origin', async () => {
 const program = await fs.readFile(root + 'gd-online.js', 'utf8');
 const base = 'https://zaply.test/games/ports/geometry-dash/';
 const requests = [];
 class XMLHttpRequest {
   open(method, url) { requests.push([method, url]); }
 }
 const window = {fetch: (input, init) => requests.push([init.method, input])};
 vm.runInNewContext(program, {window, document: {baseURI: base}, URL, Request, XMLHttpRequest});
 const level = 'https://www.boomlings.com/database/getGJLevels21.php';
 new XMLHttpRequest().open('POST', 'https://gd-proxy.webdashers.workers.dev/getGJLevels21.php');
 const song = 'http://geometrydashcontent.com/songs/467339.mp3';
 window.fetch('/__proxy?url=' + encodeURIComponent(song), {method: 'GET'});
 window.fetch('gd_web.wasm.br', {method: 'GET'});
 const online = url => base + 'online?url=' + encodeURIComponent(url);
 assert.deepEqual(requests, [['POST', online(level)], ['GET', online(song)], ['GET', 'gd_web.wasm.br']]);
});

test('the relay forwards level reads and rejects external targets and game writes', async () => {
 const relay = (url, options) => new Request('https://zaply.test' + GEOMETRY_DASH_ONLINE_PATH + '?url=' + encodeURIComponent(url), options);
 const level = 'http://www.boomlings.com/database/getGJLevels21.php';
 const params = 'type=0&str=10565740';
 const response = await handleGeometryDashOnline(relay(level, {
   method: 'POST',
   headers: {origin: 'null', authorization: 'Bearer session'},
   body: params,
 }), async (url, options) => {
   assert.equal(url.href, level.replace('http:', 'https:'));
   assert.equal(options.body, params);
   assert.equal(options.headers.Authorization, undefined);
   assert.equal(options.redirect, 'manual');
   return new Response('1:10565740:2:Bloodbath');
 });
 assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
 assert.equal(await response.text(), '1:10565740:2:Bloodbath');
 const unexpected = () => assert.fail('Unexpected upstream request');
 for (const url of ['https://example.com/database/getGJLevels21.php', 'https://www.boomlings.com/database/uploadGJLevel21.php']) {
   assert.equal((await handleGeometryDashOnline(relay(url, {method: 'POST', body: params}), unexpected)).status, 404);
 }
 assert.equal((await handleGeometryDashOnline(relay(level, {method: 'POST', body: 'x'.repeat(8193)}), unexpected)).status, 413);
});

test('blocked database requests fall back without forwarding account credentials', async () => {
 const level = 'https://www.boomlings.com/database/downloadGJLevel22.php';
 const url = 'https://zaply.test' + GEOMETRY_DASH_ONLINE_PATH + '?url=' + encodeURIComponent(level);
 const response = await handleGeometryDashOnline(new Request(url, {
   method: 'POST',
   body: 'levelID=10565740&accountID=1&gjp2=private',
 }), async (target, options) => {
   if (target.href === level) return new Response(null, {status: 403});
   assert.equal(target.origin, 'https://api.sngdu.com');
   assert.equal(target.searchParams.get('b'), 'database/downloadGJLevel22.php');
   assert.equal(options.body, 'levelID=10565740');
   return new Response('level');
 });
 assert.equal(await response.text(), 'level');
});

const saveProgram = await fs.readFile(root+'gd-saves.js', 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

function fixture(existing = []) {
 const transactions = [];
 const stored = new Map(existing);
 let requested = 0;
 const window = {__gdGameStarted:true,Module:{_gd_frames_get:()=>5,_gd_request_save:()=>{ requested++; }}};
 const indexedDB = {open() {
   const request = {result:{close(){},transaction(_name,mode) {
     const transaction = {objectStore:()=>({
       getAllKeys:()=>({result:[...stored.keys()]}),
       getAll:()=>({result:[...stored.values()]}),
       put:(value,key)=>{ transaction.commit = () => stored.set(key,value); },
     })};
     transactions.push(transaction);
     if (mode === 'readonly') queueMicrotask(() => transaction.oncomplete());
     return transaction;
   }}};
   queueMicrotask(() => request.onsuccess());
   return request;
 }};
 vm.runInNewContext(saveProgram, {window,indexedDB,setTimeout,clearTimeout,console:{warn(){}},Uint8Array,ArrayBuffer});
 return {saves:window.zaplyGeometryDashSaves, transactions, stored, requests:()=>requested};
}

test('saved Geometry Dash progress is restored in the directory actually read by the engine',async()=>{
 const {saves} = fixture([['AppData/CCGameManager.dat',Uint8Array.of(5,6)],['AppData/CCLocalLevels.dat',Uint8Array.of(7)],['AppData/logo.png',Uint8Array.of(9)]]);
 const writes = [];
 await saves.restore({writeFile(name,bytes){writes.push([name,[...bytes]]);}});
 assert.deepEqual(writes,[['/Resources/CCGameManager.dat',[5,6]],['/Resources/CCLocalLevels.dat',[7]]]);
});

test('home exit waits for the deferred native save callbacks and both database commits',async()=>{
 const {saves,transactions,stored,requests} = fixture();
 let done = false;
 const pending = saves.flush().then(()=>{done = true;});
 await settle();
 assert.equal(requests(),1);
 assert.equal(done,false);
 saves.write('AppData/CCGameManager.dat',Uint8Array.of(4));
 await settle();
 transactions[0].commit(); transactions[0].oncomplete();
 await settle();
 assert.equal(done,false);
 saves.write('AppData/CCLocalLevels.dat',Uint8Array.of(6));
 await settle();
 assert.equal(done,false);
 transactions[1].commit(); transactions[1].oncomplete();
 await pending;
 assert.deepEqual([...stored.keys()],['AppData/CCGameManager.dat','AppData/CCLocalLevels.dat']);
});

test('home exit reports a failed Geometry Dash transaction',async()=>{
 const {saves,transactions} = fixture();
 const pending = saves.flush();
 saves.write('AppData/CCGameManager.dat',Uint8Array.of(4));
 saves.write('AppData/CCLocalLevels.dat',Uint8Array.of(6));
 await settle();
 transactions[0].error = new Error('disk full');
 transactions[0].onabort();
 transactions[1].oncomplete();
 await assert.rejects(pending,/disk full/);
});

