import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
const ids=['minecraft-26-3','gta-iii','pes-6','super-mario-64','half-life','skate-3','geometry-dash'];
for(const id of ids){
 const root=path.resolve('public/games/ports',id);const files=[];
 if(id!=='minecraft-26-3'){
  const source=JSON.parse(await readFile(path.join(root,'SOURCE.json'),'utf8'));
  source.integrity='Final installed file sizes and hashes are in FILES.json; this document records acquisition provenance.';
  source.files=source.files.map(({file,source})=>({file,source}));
  await writeFile(path.join(root,'SOURCE.json'),JSON.stringify(source,null,2));
 }
 async function visit(folder){for(const entry of await readdir(folder,{withFileTypes:true})){
  const absolute=path.join(folder,entry.name);const relative=path.relative(root,absolute).replaceAll('\\','/');
  if(relative==='FILES.json'||relative.startsWith('halva_en_out/'))continue;
  if(entry.isDirectory()){await visit(absolute);continue;}
  const hash=createHash('sha256');for await(const chunk of createReadStream(absolute))hash.update(chunk);
  files.push({file:relative,bytes:(await stat(absolute)).size,sha256:hash.digest('hex')});
 }}
 await visit(root);files.sort((a,b)=>a.file.localeCompare(b.file));
 if(!files.some(file=>file.file==='index.html'))throw Error(id+': entry not installed');
 const html=await readFile(path.join(root,'index.html'),'utf8');
 if(/(?:src|href)=["']\/runtime\//.test(html))throw Error(id+': old proxy in entry');
 await writeFile(path.join(root,'FILES.json'),JSON.stringify({game:id,finalizedAt:new Date().toISOString(),bytes:files.reduce((sum,file)=>sum+file.bytes,0),files},null,2));
 console.log(id+': '+files.length+' files, '+Math.round(files.reduce((sum,file)=>sum+file.bytes,0)/1048576)+' MB');
}
