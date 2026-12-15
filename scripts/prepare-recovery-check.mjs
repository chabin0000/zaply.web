import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const files=['/ruffle/a71cef02d58dcec6f55f.wasm','/games/ports/gta-iii/zaply-world/world-001.zpw','/games/ports/geometry-dash/gd_web.wasm.br'];
const items=[];
for(const path of files) {
  const data=await readFile('public'+path);
  items.push({path,size:data.length,hash:createHash('sha256').update(data).digest('hex')});
}
const html=`<!doctype html><html><head><meta charset="utf-8"><title>Asset integrity check</title></head><body><h1>Asset integrity check</h1><pre id="result">Checking...</pre><script type="module">
const items=${JSON.stringify(items)};
const out=document.getElementById('result');out.textContent='';
for(const item of items){
 try{
  const r=await fetch(item.path,{cache:'no-store'});const b=await r.arrayBuffer();
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(n=>n.toString(16).padStart(2,'0')).join('');
  out.textContent+=JSON.stringify({path:item.path,status:r.status,expected:item.size,actual:b.byteLength,hashMatches:hash===item.hash,encoding:r.headers.get('Content-Encoding')})+'\\n';
 }catch(e){out.textContent+=item.path+' '+e.stack+'\\n';}
}
</script></body></html>`;
await writeFile('public/games/recovery-check.html',html);
await writeFile('.local/recovery-assets-v2/games/recovery-check.html',html);
