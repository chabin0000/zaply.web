import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { proxyGasAsset } from '../worker/src/gas-assets.js';
import { GAMES } from '../src/domain/games.js';
import { searchGames } from '../src/domain/catalog.js';
import { REMOTE_GAMES } from '../src/domain/console-catalog.js';
import { createMinecraftDocument } from '../src/games/minecraft-document.js';

test('Minecraft is inserted as a self-contained GAS document without navigating a remote page', async () => {
  const html = createMinecraftDocument('https://owned-assets.test');
  assert.match(html, /worldsDB:"zaply-minecraft-1-12"/);
  assert.match(html, /src="https:\/\/owned-assets.test\/games\/minecraft\/classes-chromebook-v2.js"/);
  assert.match(html, /url:"https:\/\/owned-assets.test\/games\/minecraft\/assets-u3.epk"/);
  assert.match(html, /frame-src 'none'/);
  assert.doesNotMatch(html, /<iframe|WebAssembly\.Suspending|zaplyhub\.web\.app/);
  assert.throws(() => createMinecraftDocument('data:text/html,hello'));
  const player = await readFile('src/ui/console-library.js', 'utf8');
  assert.match(player, /frame\.srcdoc = createMinecraftDocument/);
  assert.doesNotMatch(player, /frame\.setAttribute\("src"|frame\.src\s*=/);
});

test('home launches the 1.12.2 JavaScript runtime without JSPI and preserves its storage key', async () => {
  const minecraft = REMOTE_GAMES.find(game => game.id === 'minecraft-26-3');
  assert.equal(minecraft.entry, '/games/minecraft/js.html');
  assert.equal(minecraft.mode, 'native');
  assert.match(minecraft.title, /1\.12\.2/);
  const js = await readFile('public/games/minecraft/js.html', 'utf8');
  assert.match(js, /worldsDB: "zaply-minecraft-1-12"/);
  assert.doesNotMatch(js, /WebAssembly\.Suspending|assets-u3\.epw/);
});

test('bundled home assets remain available when Firebase returns a quota error', async () => {
  let upstreamCalls = 0;
  const blocked = async () => { upstreamCalls++; return new Response('Quota Exceeded', {status:402}); };
  const assets = {fetch: async request => new URL(request.url).pathname === '/app.js'
    ? new Response('home()', {headers:{'Content-Type':'text/javascript'}})
    : new Response('Not found', {status:404})};
  const home = await proxyGasAsset(new Request('https://worker.test/app.js'), blocked, assets);
  assert.equal(home.status, 200);
  assert.equal(await home.text(), 'home()');
  assert.equal(upstreamCalls, 0);
  assert.equal(home.headers.get('Access-Control-Allow-Origin'), '*');
  const legacy = await proxyGasAsset(new Request('https://worker.test/games/2048/index.html'), blocked, assets);
  assert.equal(legacy.status, 404);
  assert.equal(upstreamCalls, 0);
});

test('compressed JavaScript runtime is served as gzip JavaScript without fetching Firebase', async () => {
  const assets = {fetch: async request => {
    assert.equal(new URL(request.url).pathname, '/games/minecraft/classes-u3.js.gz');
    return new Response('compressed-bytes', {headers:{'Content-Type':'application/gzip'}});
  }};
  const response = await proxyGasAsset(new Request('https://worker.test/games/minecraft/classes-u3.js'), () => {throw Error('Firebase unavailable');}, assets);
  assert.equal(response.headers.get('Content-Encoding'), 'gzip');
  assert.match(response.headers.get('Content-Type'), /javascript/);
  assert.equal(await response.text(), 'compressed-bytes');
});

test('Minecraft is discoverable in Korean and retains a stable world-storage origin inside GAS', () => {
  for (const query of ['마크','마인크래프트','minecraft']) assert.equal(searchGames(GAMES,query)[0].id,'minecraft');
  const game = GAMES.find(game=>game.id==='minecraft');
  assert.equal(game.nativeFrame,true);
  assert.equal(game.entry,'/games/minecraft/index.html');
});

test('GAS can embed Minecraft and spawn local workers without applying its relaxed policy to other games', async () => {
  const upstream = async () => new Response('test', {headers:{'Content-Type':'text/html'}});
  const response = await proxyGasAsset(new Request('https://worker.test/games/minecraft/wasm.html'),upstream);
  const csp = response.headers.get('Content-Security-Policy');
  assert.match(csp,/worker-src 'self' blob:/);
  assert.match(csp,/frame-ancestors 'self' https:\/\/script.google.com https:\/\/\*.googleusercontent.com/);
  assert.match(csp,/object-src 'none'/);
  const other = await proxyGasAsset(new Request('https://worker.test/games/2048/index.html'),upstream);
  assert.equal(other.headers.has('Content-Security-Policy'),false);
});

test('versioned Minecraft engines are cached but the launcher is revalidated', async () => {
  const upstream = async () => new Response('test',{headers:{'Cache-Control':'no-cache'}});
  for(const filename of ['assets-u3.epw','classes-u3.js','languages-u3.epk']) {
    const r=await proxyGasAsset(new Request(`https://worker.test/games/minecraft/${filename}`),upstream);
    assert.match(r.headers.get('Cache-Control'),/immutable/);
  }
  const r=await proxyGasAsset(new Request('https://worker.test/games/minecraft/index.html'),upstream);
  assert.equal(r.headers.get('Cache-Control'),'no-cache');
});

test('both Minecraft runtimes share world storage and imported WASM payload is complete',async()=>{
  const [wasm,js,payload]=await Promise.all(['wasm.html','js.html','assets-u3.epw'].map(name=>readFile(`public/games/minecraft/${name}`)));
  for(const doc of [wasm,js]) assert.match(doc.toString(),/worldsDB: "zaply-minecraft-1-12"/);
  assert.equal(payload.toString('ascii',0,8),'EAG$WASM');
  assert.equal(payload.readUInt32LE(8),payload.length);
});
