import fs from 'node:fs/promises';import{gzipSync}from'node:zlib';import vm from 'node:vm';import path from 'node:path';import{createHash}from'node:crypto';
const root=path.resolve('public/games/ports/gta-iii');const source=JSON.parse(await fs.readFile(path.join(root,'SOURCE.json'),'utf8'));
const wasm=(await fs.readFile(path.join(root,'games/gta3/re3.wasm'))).toString('latin1');
const audio=[...new Set((wasm.match(/AUDIO[\\/][a-zA-Z0-9_]{2,24}\.(?:wav|WAV|mp3|MP3)/g)||[]).map(x=>x.replaceAll('\\','/').toLowerCase()))];
let cursor=0,added=0;await Promise.all(Array.from({length:8},async()=>{while(cursor<audio.length){const rel='gta3-assets/local/'+audio[cursor++];const dest=path.join(root,rel);if(await fs.stat(dest).catch(()=>null))continue;const url='https://wasmarcade.com/'+rel;let last;for(let attempt=0;attempt<3;attempt++){try{const r=await fetch(url,{signal:AbortSignal.timeout(45000)});if(!r.ok)throw Error('HTTP '+r.status);const bytes=Buffer.from(await r.arrayBuffer());if(/text\/html/.test(r.headers.get('content-type')||''))throw Error('HTML instead of audio');await fs.writeFile(dest,bytes);source.files.push({file:rel,source:url});added++;console.log('Installed engine audio '+audio[cursor-1]);last=null;break;}catch(e){last=e;}}if(last)throw Error(rel+': '+last.message);}}));
await fs.writeFile(path.join(root,'SOURCE.json'),JSON.stringify(source,null,2));
const context={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'gta3sky/packages.js'),'utf8'),context);
const packageInfo=context.window.DATA_PACKAGE;const packed=Buffer.concat(await Promise.all(packageInfo.chunks.map(f=>fs.readFile(path.join(root,'gta3sky',f)))));
const entries=new Map(packageInfo.files.map(f=>[f.filename.replace(/^\//,''),packed.subarray(f.start,f.end)]));
const bulk=new Set(['class','kjah','rise','lips','game','msx','flash','chat','police','city','water']);
async function visit(folder){for(const file of await fs.readdir(folder,{withFileTypes:true})){const absolute=path.join(folder,file.name);if(file.isDirectory()){if(file.name!=='sfx.raw')await visit(absolute);continue;}const rel=path.relative(root,absolute).replaceAll('\\','/');if(/\/audio\/([^/]+)\.wav$/.test(rel)&&bulk.has(path.basename(rel,'.wav')))continue;entries.set(rel,await fs.readFile(absolute));}}
await visit(path.join(root,'gta3-assets/local'));
const out=path.join(root,'zaply-world');await fs.mkdir(out,{recursive:true});let list=[],buffers=[],size=0;const chunks=[];
async function flush(){if(!list.length)return;const name='world-'+String(chunks.length).padStart(3,'0')+'.zpw';const decoded=Buffer.concat(buffers);const bytes=gzipSync(decoded,{level:6});await fs.writeFile(path.join(out,name),bytes);chunks.push({file:'zaply-world/'+name,encoding:'gzip',bytes:bytes.length,decodedBytes:decoded.length,sha256:createHash('sha256').update(bytes).digest('hex'),entries:list});list=[];buffers=[];size=0;}
for(const[file,data]of [...entries].sort(([a],[b])=>a.localeCompare(b))){if(size&&size+data.length>16*1048576)await flush();list.push({path:'/'+file,offset:size,bytes:data.length});buffers.push(data);size+=data.length;}await flush();
await fs.writeFile(path.join(root,'zaply-world.json'),JSON.stringify({version:1,files:entries.size,bytes:chunks.reduce((sum,c)=>sum+c.bytes,0),engineAudio:audio,chunks}));
console.log('World install:',entries.size,'files,',Math.round(chunks.reduce((sum,c)=>sum+c.bytes,0)/1048576),'MB,',chunks.length,'chunks;',added,'missing engine audio files added.');

for(const file of await fs.readdir(out)){if(/^world-[0-9]{3}\.bin$/.test(file))await fs.unlink(path.join(out,file));}
