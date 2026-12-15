import {mkdir,readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=new URL('../../.local/minecraft-server/',import.meta.url);
await mkdir(root,{recursive:true});await mkdir(new URL('plugins/',root),{recursive:true});
const headers={'User-Agent':'ZAPLY local Minecraft server preparation'};
async function json(url){const r=await fetch(url,{headers});if(!r.ok)throw Error(`${url}: ${r.status}`);return r.json();}
async function install(url,path,expected){
 let bytes;try{bytes=await readFile(new URL(path,root));}catch{}
 const hash=b=>createHash('sha256').update(b).digest('hex');
 if(!bytes||hash(bytes)!==expected){const r=await fetch(url,{headers});if(!r.ok)throw Error(`Download failed: ${r.status}`);bytes=Buffer.from(await r.arrayBuffer());if(hash(bytes)!==expected)throw Error('Checksum mismatch: '+path);await writeFile(new URL(path,root),bytes);}
 return {path,sha256:hash(bytes),bytes:bytes.length,url};
}
const builds=await json('https://fill.papermc.io/v3/projects/paper/versions/26.3/builds');
const build=builds.find(b=>b.channel==='STABLE');if(!build)throw Error('No stable Paper 26.3 build');const paper=build.downloads['server:default'];
const release=await json('https://api.github.com/repos/PlanetDogeCodes/EaglerXPaper/releases/latest');const plugin=release.assets.find(a=>a.name.endsWith('.jar'));if(!plugin?.digest?.startsWith('sha256:'))throw Error('Missing plugin checksum');
const java=(await json('https://api.adoptium.net/v3/assets/latest/25/hotspot?architecture=x64&image_type=jre&os=windows'))[0].binary.package;
const installed=await Promise.all([install(paper.url,'paper.jar',paper.checksums.sha256),install(plugin.browser_download_url,'plugins/EaglerXPaper.jar',plugin.digest.slice(7)),install(java.link,'java.zip',java.checksum)]);
for(const item of installed)console.log(item.path+' checksum verified ('+Math.round(item.bytes/1048576)+' MB)');
async function seed(path,content){try{await access(new URL(path,root));}catch{await writeFile(new URL(path,root),content);}}
await seed('eula.txt','# Read https://aka.ms/MinecraftEULA before accepting.\neula=false\n');
await seed('server.properties',`server-ip=127.0.0.1
server-port=25565
motd=ZAPLY Friends
max-players=8
view-distance=5
simulation-distance=3
pause-when-empty-seconds=60
online-mode=true
white-list=true
enforce-whitelist=true
enable-rcon=false
enable-query=false
max-chained-neighbor-updates=100000
sync-chunk-writes=true
`);
await writeFile(new URL('installed.json',root),JSON.stringify({paperVersion:'26.3',paperBuild:build.id,plugin:release.tag_name,installed,preparedAt:new Date().toISOString(),status:'prepared; EULA not accepted; not running or exposed'},null,2));
console.log('Prepared: '+fileURLToPath(root));
