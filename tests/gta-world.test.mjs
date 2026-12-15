import test from 'node:test';import assert from 'node:assert/strict';import{readFile,stat}from'node:fs/promises';import vm from'node:vm';import{loadInstalledGTAWorld}from'../src/games/gta-world.js';
const base='https://zaply.local/games/ports/gta-iii/';
const localFetch=async url=>new Response(await readFile('public'+new URL(url).pathname),{status:200});
test('GTA mounts the complete world, opening cutscene and missing engine audio before gameplay',async()=>{
 const mounted=new Map();const progress=[];const links=new Map();const dirs=new Set();
 const result=await loadInstalledGTAWorld({mkdirTree(path){assert.ok(!dirs.has(path),'directory created only once');dirs.add(path);},writeFile(path,bytes){mounted.set(path,bytes.length);},symlink(target,path){links.set(path,target);}},{base,fetcher:localFetch,onProgress:step=>progress.push(step)});
 const manifest=JSON.parse(await readFile('public/games/ports/gta-iii/zaply-world.json','utf8'));
 assert.equal(links.get('/gta3-assets/local/ANIM/CUTS.IMG'),'/gta3-assets/local/anim/cuts.img');
 assert.ok([...links.keys()].some(path=>path.startsWith('/gta3-assets/local/models/')&&!path.includes('/gta3.img/')));
 assert.equal(result.files,manifest.files);assert.equal(mounted.size,manifest.files);assert.equal(progress.at(-1).completed,manifest.files);
 for(const file of ['anim/cuts.img','anim/cuts.dir','audio/comopen.wav','audio/subopen.wav','audio/jb.mp3','audio/bet.mp3','data/main.scm','data/maps/gta3.ide','models/gta3.dir'])assert.ok(mounted.get('/gta3-assets/local/'+file)>0,file);
 const context={window:{}};vm.runInNewContext(await readFile('public/games/ports/gta-iii/gta3sky/packages.js','utf8'),context);const pkg=context.window.DATA_PACKAGE;
 const bytes=Buffer.concat(await Promise.all(pkg.chunks.map(file=>readFile('public/games/ports/gta-iii/gta3sky/'+file))));const directory=pkg.files.find(file=>file.filename.endsWith('/models/gta3.dir'));const index=bytes.subarray(directory.start,directory.end);
 for(let offset=0;offset+32<=index.length;offset+=32){const name=index.subarray(offset+8,offset+32).toString('ascii').replace(/\0.*$/,'').toLowerCase();if(name)assert.ok(mounted.has('/gta3-assets/local/models/gta3.img/'+name),name);}
 for(const file of manifest.engineAudio)assert.ok((await stat('public/games/ports/gta-iii/gta3-assets/local/'+file)).size>0,file);
});
test('GTA rejects a damaged chunk instead of starting with incomplete map files',async()=>{
 let writes=0;await assert.rejects(loadInstalledGTAWorld({mkdirTree(){},writeFile(){writes++;}},{base,fetcher:async url=>{const r=await localFetch(url);if(String(url).endsWith('.zpw')){const b=new Uint8Array(await r.arrayBuffer());b[0]^=1;return new Response(b);}return r;}}),/무결성/);assert.equal(writes,0);
});
test('GTA boot awaits the installed world and does not discard failures into streaming fallback',async()=>{
 const source=await readFile('public/games/ports/gta-iii/games/gta3/game.js','utf8');const init=source.slice(source.indexOf('async initFS()'),source.indexOf('    ensureGameDirs(Module);',source.indexOf('async initFS()')));
 assert.match(init,/await window.loadZaplyGTAWorld/);assert.doesNotMatch(init,/loadDataChunks\(|streaming per file|warmStartupAssets\(/);
 const launcher=await readFile('public/games/ports/gta-iii/index.html','utf8');assert.ok(launcher.indexOf('installed-world.js')<launcher.indexOf('src="games/gta3/game.js'));
});

test('GTA downloads concurrently with a bounded three-chunk working set',async()=>{
 let active=0,peak=0;
 const manifest=JSON.parse(await readFile('public/games/ports/gta-iii/zaply-world.json','utf8'));
 const fetcher=async url=>{
   if(!String(url).endsWith('.zpw'))return localFetch(url);
   active++;peak=Math.max(peak,active);
   await new Promise(resolve=>setTimeout(resolve,10));
   const response=await localFetch(url);active--;return response;
 };
 await loadInstalledGTAWorld({mkdirTree(){},writeFile(){}},{base,fetcher,concurrency:100});
 assert.equal(peak,3);assert.equal(active,0);assert.ok(manifest.chunks.length>3);
});
