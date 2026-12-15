import { createWriteStream } from "node:fs";
import { mkdir, readFile, writeFile, appendFile, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import path from "node:path";

const registry = await fetch("https://client.goldhq.net/builds.json").then(r=>r.json());
const build = registry.builds.find(b=>b.minecraftVersion === "26.3");
const preset = build.offlineDownloads.find(b=>b.preset === "recommended");
const cache = path.resolve(".local/console-install/minecraft26.html");
const output = path.resolve("public/games/ports/minecraft-26-3");
await mkdir(path.dirname(cache),{recursive:true});
await mkdir(output,{recursive:true});
let cached = false;
try { cached = (await stat(cache)).size === preset.offlineBytes; } catch {}
if(!cached) {
  console.log("Downloading official Minecraft 26.3 standalone release ("+Math.round(preset.offlineBytes/1048576)+" MB)…");
  const response=await fetch(preset.file);if(!response.ok)throw Error("Release download HTTP "+response.status);
  await pipeline(Readable.fromWeb(response.body),createWriteStream(cache));
}
const archive=await readFile(cache);
const digest=createHash("sha256").update(archive).digest("hex");
if(digest!==preset.offlineSha256)throw Error("Standalone release checksum mismatch");
const metaTag=Buffer.from('<script id="eagler26-offline-meta" type="application/json">');
let start=archive.indexOf(metaTag)+metaTag.length;
const meta=JSON.parse(archive.subarray(start,archive.indexOf("</script>",start)).toString("utf8"));
const encodedFiles=[];
for(const [name,resource] of Object.entries(meta.resources)){
  const dest=path.join(output,"payload",name+".zpb");
  if(!dest.startsWith(output+path.sep))throw Error("Invalid release resource path");
  await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,new Uint8Array());
  encodedFiles.push({name,resource,dest});
}
const open=Buffer.from('<script type="application/x-eagler26-chunk"');
let cursor=0,chunks=0;
while((cursor=archive.indexOf(open,cursor))>=0){
  const tagEnd=archive.indexOf(">",cursor);
  const tag=archive.subarray(cursor,tagEnd+1).toString("ascii");
  const name=/data-r="([^"]+)"/.exec(tag)[1];
  const length=Number(/data-len="(\d+)"/.exec(tag)[1]);
  const checksum=Number(/data-sum="(\d+)"/.exec(tag)[1]);
  const end=archive.indexOf("</script>",tagEnd);
  const bytes=Buffer.alloc(length);let count=0,s1=0,s2=0;
  for(let i=tagEnd+1;i<end;i++){
    let code=archive[i];if(code===meta.encoding.escape)code=meta.encoding.unsafe[archive[++i]-meta.encoding.base];
    bytes[count++]=code;s1=(s1+code)|0;s2=(s2+s1)|0;
  }
  if(count!==length||(((s1&65535)^(s2<<16))>>>0)!==checksum)throw Error("Corrupt release chunk: "+name);
  const item=encodedFiles.find(item=>item.name===name);if(!item)throw Error("Unknown chunk");
  await appendFile(item.dest,bytes);cursor=end+9;chunks++;
}
for(const {name,resource,dest} of encodedFiles){
  const packed=await readFile(dest);if(packed.length!==resource.stored)throw Error("Incomplete resource: "+name);
  const bytes=resource.encoding==="gzip"?gunzipSync(packed):packed;
  if(bytes.length!==resource.size||createHash("sha256").update(bytes).digest("hex")!==resource.sha256)throw Error("Resource checksum failed: "+name);
}
const scriptMarker=Buffer.from('<script>\n// Eagler26 offline bootstrap');
const scriptStart=archive.indexOf(scriptMarker)+8;
const bootstrap=archive.subarray(scriptStart,archive.indexOf("</script>",scriptStart)).toString("utf8");
const styleStart=archive.indexOf("<style>")+7;
const css=archive.subarray(styleStart,archive.indexOf("</style>",styleStart)).toString("utf8");
const bodyStart=archive.indexOf("<body>")+6;
const body=archive.subarray(bodyStart,archive.indexOf(open,bodyStart)).toString("utf8").replace(/<script>__eaglerOffline.begin\(\)<\/script>/,"");
await writeFile(path.join(output,"offline-bootstrap.js"),bootstrap);
await writeFile(path.join(output,"metadata.json"),JSON.stringify(meta));
await writeFile(path.join(output,"index.html"),`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>Minecraft 26.3 · ZAPLY</title><style>${css}</style></head><body>${body}<script src="launch.js"></script></body></html>`);
await writeFile(path.join(output,"SOURCE.json"),JSON.stringify({version:"26.3",release:preset.file,sha256:digest,buildId:meta.build.buildId,resources:encodedFiles.map(({name,resource})=>({name,...resource})),chunks},null,2));
console.log("Minecraft 26.3 installed and verified:",encodedFiles.length,"resources,",chunks,"chunks.");
