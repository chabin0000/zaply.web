import { fixSkatePackSize } from './fix-skate-pack.mjs';
// Build-time installation of pinned engine artifacts. No runtime upstream fetch.
import { mkdir, readFile, writeFile, stat, rename } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { createHash } from "node:crypto";
import vm from "node:vm";
import path from "node:path";

const target=process.argv[2];
const roots={
 "super-mario-64":"https://notan127.github.io/SM64-PC-Port-WebGL/",
 "pes-6":"https://pes6.optijuegos.net/",
 "half-life":"https://pixelsuft.github.io/hl/",
 "gta-iii":"https://wasmarcade.com/",
 "skate-3":"https://skate.aaddpp.lol/",
};
if(!roots[target])throw Error("Select an installed game");
const origin=new URL(roots[target]);
const output=path.resolve("public/games/ports",target);
await mkdir(output,{recursive:true});
const installed=[];
const seen=new Set();
async function install(file,{url=new URL(file,origin).href,follow=true,optional=false}={}){
 if(seen.has(file))return;seen.add(file);
 const dest=path.resolve(output,file);if(!dest.startsWith(output+path.sep))throw Error("Unsafe artifact path");
 await mkdir(path.dirname(dest),{recursive:true});
 let exists=false;try{exists=(await stat(dest)).size>0;}catch{}
 if(!exists){
  let failure;
  for(let attempt=0;attempt<3;attempt++){
   try{
    const response=await fetch(url,{signal:AbortSignal.timeout(180000)});
    if(!response.ok)throw Error(file+": HTTP "+response.status);
    await pipeline(Readable.fromWeb(response.body),createWriteStream(dest+".download"));
    await rename(dest+".download",dest);failure=null;break;
   }catch(error){failure=error;if(attempt<2)await new Promise(r=>setTimeout(r,1000));}
  }
  if(failure){if(optional)return;throw failure;}
 }
 const data=await readFile(dest);
 installed.push({file,source:url,bytes:data.length,sha256:createHash("sha256").update(data).digest("hex")});
 if(!follow||! /\.(?:html|js|css)$/.test(file))return;
 const text=data.toString("utf8");const refs=[];
 if(file.endsWith(".html"))for(const m of text.matchAll(/<(?:script|link|img)\b[^>]*(?:src|href)\s*=\s*["']([^"']+)["']/gi))refs.push(m[1]);
 if(file.endsWith(".css"))for(const m of text.matchAll(/url\(["']?([^"')]+)["']?\)/g))refs.push(m[1]);
 if(file.endsWith(".js")){
  for(const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["']([^"']+\.js(?:\?[^"']*)?)["']/g))refs.push(m[1]);
  for(const m of text.matchAll(/new URL\(\s*["']([^"']+\.(?:js|wasm|png|jpg|svg))(?:\?[^"']*)?["']\s*,\s*import.meta.url/g))refs.push(m[1]);
 }
 for(const ref of refs){
  if(/^(?:data:|blob:|#|https?:|\/\/)/.test(ref))continue;
  const absolute=new URL(ref,new URL(file,origin));
  if(absolute.origin!==origin.origin||!absolute.pathname.startsWith(origin.pathname))continue;
  const name=decodeURIComponent(absolute.pathname.slice(origin.pathname.length));
  if(!name||/\.(?:html)$/.test(name)&&name!==file)continue;
  await install(name,{url:absolute.href});
 }
}

if(target==="super-mario-64"){
 await install("index.html");
 for(const file of ["game/sm64.us.f3dex2e.wasm","game/sm64config.txt","game/DynOS.1.0.config.txt"])await install(file,{follow:false});
}
if(target==="pes-6"){
 await install("index.html");
 for(const file of ["PES6Recomp.js","PES6Recomp.wasm.gz","PES6Recomp.data.gz","assets/pak-commentary.json","assets/pak-commentary-mariano.json"])await install(file,{follow:false});
 await install("game.pak",{url:"https://gitlab.com/api/v4/projects/87089186/packages/generic/game/1.0/iamarianotraining.html",follow:false});
 let cfg=await readFile(path.join(output,"js/config.js"),"utf8");
 cfg=cfg.replace(/pak:\s*'[^']*'/,"pak: new URL('../game.pak',new URL('js/',document.baseURI)).href").replace(/adsClient:\s*'[^']*'/,"adsClient: ''").replace(/netServer:\s*'[^']*'/,"netServer: ''").replace(/chat:\s*'[^']*'/,"chat: ''");
 await writeFile(path.join(output,"js/config.js"),cfg);
 await writeFile(path.join(output,"auto-start.js"),`const wait=setInterval(()=>{const g=window.PES6;if(!g?.Storage?.isReady?.())return;clearInterval(wait);g.Runtime.Player.start('off');},150);`);
 const html=await readFile(path.join(output,"index.html"),"utf8");
 if(!html.includes('src="auto-start.js"'))await writeFile(path.join(output,"index.html"),html.replace(/<\/body>/i,'<style>body>header,body>footer,.sidebar,.about{display:none!important}.layout{display:block!important;max-width:none!important;margin:0!important;padding:0!important}.player-col{width:100%!important}.player{width:100%!important;max-height:calc(100vh - 60px)!important}#startWithCommentary,#startWithMariano{display:none!important}</style><script src="auto-start.js"></script></body>'));
}
if(target==="half-life"){
 for(const file of ["xash.html","browserfs.min.js","mods.js","xash.js","xash.html.mem","client.js","menu.js","server.js"])await install(file,{optional:["client.js","menu.js","server.js"].includes(file)});
 const pieces=Array.from({length:21},(_,index)=>`halva_en_out/halva_en-${index}.zip`);
 let next=0;await Promise.all(Array.from({length:4},async()=>{while(next<pieces.length)await install(pieces[next++],{follow:false});}));
 const combined=createWriteStream(path.join(output,"halva_en.zip"));
 for(const file of pieces){const data=await readFile(path.join(output,file));if(!combined.write(data))await new Promise(resolve=>combined.once("drain",resolve));}
 await new Promise(resolve=>combined.end(resolve));
 const xash=(await readFile(path.join(output,"xash.html"),"utf8"))
  .replace('mem = Math.round(window.location.hash.substring(1));','mem = 150;')
  .replace("Module.websocket.url = 'wsproxy://4.tcp.ngrok.io:10657/';","Module.websocket.url = '';")
  .replace('Module.setStatus("Scripts downloaded!");','Module.setStatus("ZAPLY 게임 데이터를 불러오는 중…"); startXash();');
 await writeFile(path.join(output,"index.html"),xash);
 // Keep only the installed game; optional expansion downloads are not runtime dependencies.
 await writeFile(path.join(output,"mods.js"),"zipMods=[['halva_en.zip','Half-Life',214283501,0,0]];pkgMods=[];");
}
if(target==="gta-iii"){
 for(const file of ["games/gta3/game.js","games/gta3/index.js","games/gta3/re3.wasm","games/gta3/preload_files.list","games/gta3/warm.json","gta3sky/packages.js"])await install(file);
 const context={window:{}};vm.runInNewContext(await readFile(path.join(output,"gta3sky/packages.js"),"utf8"),context);
 const pack=context.window.DATA_PACKAGE;
 for(const chunk of pack.chunks)await install("gta3sky/"+chunk,{follow:false});
 const packed=new Set(pack.files.map(file=>file.filename));
 const bytes=Buffer.concat(await Promise.all(pack.chunks.map(chunk=>readFile(path.join(output,"gta3sky",chunk)))));
 const extract=name=>{const file=pack.files.find(file=>file.filename.endsWith('/'+name));if(!file)throw Error('Missing package index '+name);return bytes.subarray(file.start,file.end);};
 const warm=JSON.parse(await readFile(path.join(output,"games/gta3/warm.json"),"utf8"));
 const needed=new Set(warm);
 const directory=extract('models/gta3.dir');
 for(let offset=0;offset+32<=directory.length;offset+=32){const name=directory.subarray(offset+8,offset+32).toString('ascii').replace(/\0.*$/,'').toLowerCase();if(name)needed.add('/gta3-assets/local/models/gta3.img/'+name);}
 const sfx=extract('audio/sfx.sdt');
 for(let index=0;index<sfx.length/20;index++)needed.add('/gta3-assets/local/audio/sfx.raw/'+index+'.mp3');
 const code=await readFile(path.join(output,'games/gta3/game.js'),'utf8');
 const stems=code.match(/const AUDIO_MP3_STEMS = new Set\(\(([\s\S]*?)\)\.split/)[1];
 for(const stem of [...stems.matchAll(/'([^']*)'/g)].map(m=>m[1]).join('').trim().split(/\s+/))needed.add('/gta3-assets/local/audio/'+stem+'.mp3');
 for(const stem of ['head','class','kjah','rise','lips','game','msx','flash','chat','police','city','water','lib_a','lib_b','lib_c'])needed.add('/gta3-assets/local/audio/'+stem+'.wav');
 const files=[...needed].filter(file=>!packed.has(file));let cursor=0,completed=0;
 await Promise.all(Array.from({length:16},async()=>{while(cursor<files.length){const file=files[cursor++];await install(file.replace(/^\//,''),{follow:false});if(++completed%200===0)console.log('GTA installed '+completed+'/'+files.length);}}));
 let gameCode=code.replace('const DEPLOYMENT_PREFIX = "";','const DEPLOYMENT_PREFIX = new URL("./",document.baseURI).href;');
 await writeFile(path.join(output,'games/gta3/game.js'),gameCode);
 const launcher=await readFile(path.join(output,"index.html"),"utf8");
 await writeFile(path.join(output,"index.html"),launcher.replace('/runtime/gta-iii/games/gta3/game.js?v=139','games/gta3/game.js?v=139'));
}
if(target==="skate-3"){
 await install("index.html");
 await install("pkg/skate3rust.js");await install("pkg/skate3rust_bg.wasm",{follow:false});
 await install("game-data.zip",{url:"https://gamedata.xposed.wtf/skate3-game-data.zip",follow:false});
 for(let part=2;part<=7;part++)await install(`skate3-game-data-${part}.zip`,{url:`https://gamedata.xposed.wtf/skate3-game-data-${part}.zip`,follow:false});
 await writeFile(path.join(output,"manifest.json"),"[]\n");
 for(const file of ["skate3-audio.zip","skate3-ui.zip","skate3-dropper.zip"])await install(file,{url:"https://gamedata.xposed.wtf/"+file,follow:false});
 await writeFile(path.join(output,"config.json"),JSON.stringify({pack:"game-data.zip"}));
 await writeFile(path.join(output,"pack.js"),fixSkatePackSize(await readFile(path.join(output,"pack.js"),"utf8")));
 // Imported files belong to this game install, rather than the GAS document's URL.
 const host=path.join(output,"host.js");let source=await readFile(host,"utf8");
 source=source.replace("(saved || location.origin)","(saved || new URL('./',import.meta.url).href)");
 source=source.replace("{ url: config.pack, fallback:","{ url: new URL(config.pack,origin()+'/').href, fallback:");
 const engineStart=source.indexOf('  const hash =',source.indexOf('export async function engineWasm'));
 const engineEnd=source.indexOf('  return counted(await fetch(local), progress);',engineStart);
 if(engineStart>=0&&engineEnd>engineStart)source=source.slice(0,engineStart)+source.slice(engineEnd);
 await writeFile(host,source);
}
await writeFile(path.join(output,"SOURCE.json"),JSON.stringify({game:target,artifactOrigin:origin.href,installedAt:new Date().toISOString(),files:installed},null,2));
console.log(target+": "+installed.length+" local artifacts, "+Math.round(installed.reduce((sum,item)=>sum+item.bytes,0)/1048576)+" MB.");
