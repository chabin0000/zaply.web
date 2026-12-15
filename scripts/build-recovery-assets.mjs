import { mkdir, readdir, readFile, writeFile, copyFile, stat, open } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

// Keep every game available when the legacy Hosting origin hits its quota.
// Worker assets accept at most 25 MiB each. Larger payloads are stored in
// bounded chunks and streamed back at their original URLs by gas-assets.js.
const output = '.local/recovery-assets-v2';
// Stay below the upload API's ~15 MB base64 bug as well as the 25 MiB limit.
const chunkSize = 12 * 1024 * 1024;
const largeAssets = {};
let files = 0;
async function copyTree(relative = '') {
  await mkdir(join(output, relative), { recursive:true });
  for (const item of await readdir(join('public',relative), {withFileTypes:true})) {
    const path = join(relative,item.name);
    if (item.isDirectory()) {
      // Extracted Half-Life import scratch space is not used by the game.
      if (path.replaceAll('\\','/') === 'games/ports/half-life/halva_en_out') continue;
      await copyTree(path);
    } else if (/^games\/minecraft\/classes-[^/]+\.js$/.test(path.replaceAll('\\','/'))) {
      await writeFile(join(output,path)+'.gz',gzipSync(await readFile(join('public',path)),{level:9}));
    } else {
      const source = join('public',path);
      const {size} = await stat(source);
      if (size > chunkSize) {
        const key = createHash('sha256').update(path.replaceAll('\\','/')).digest('hex').slice(0,24);
        const folder = join(output,'asset-chunks',key);
        await mkdir(folder,{recursive:true});
        const handle = await open(source,'r');
        const parts = [];
        try {
          for (let offset=0,index=0;offset<size;offset+=chunkSize,index++) {
            const data=Buffer.alloc(Math.min(chunkSize,size-offset));
            let read=0;
            while(read<data.length) {
              const result=await handle.read(data,read,data.length-read,offset+read);
              if(!result.bytesRead) throw new Error(`Unexpected end of ${source}`);
              read+=result.bytesRead;
            }
            const part=`/asset-chunks/${key}/${index}.bin`;
            await writeFile(join(output,part),data);
            parts.push(part);
          }
        } finally { await handle.close(); }
        largeAssets['/'+path.replaceAll('\\','/')]={size,chunkSize,parts};
      } else {
        await copyFile(source,join(output,path));
      }
    }
    if(item.isFile()) files++;
  }
}
await copyTree();
await writeFile('worker/src/large-assets.json',JSON.stringify(largeAssets,null,2)+'\n');
console.log(`Built Worker recovery assets: ${files} files, ${Object.keys(largeAssets).length} large payloads streamed from chunks.`);
