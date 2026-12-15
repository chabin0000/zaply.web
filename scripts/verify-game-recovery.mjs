import {readFile,open,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {GAMES} from '../src/domain/games.js';
import {REMOTE_GAMES} from '../src/domain/console-catalog.js';

const origin='https://zaply-access.suhang-moa-2026.workers.dev';
const large=JSON.parse(await readFile('worker/src/large-assets.json','utf8'));
const paths=[...new Set([
  '/app.js','/game-page.js','/ruffle/ruffle.js','/games/ports/shell.js',
  ...GAMES.flatMap(game=>[game.entry,game.swf].filter(Boolean)),
  ...REMOTE_GAMES.map(game=>game.entry).filter(Boolean),
  ...Object.keys(large),
])];
const results=[];
let next=0;
await Promise.all(Array.from({length:6},async()=>{
  while(next<paths.length) {
    const path=paths[next++];
    const response=await fetch(origin+path,{method:'HEAD'});
    const record={path,status:response.status,type:response.headers.get('Content-Type'),length:response.headers.get('Content-Length')};
    const data=large[path];
    if(data&&response.ok) {
      const start=data.chunkSize-32,end=Math.min(data.size-1,data.chunkSize+31);
      const range=await fetch(origin+path,{headers:{Range:`bytes=${start}-${end}`}});
      const actual=Buffer.from(await range.arrayBuffer());
      const handle=await open('public'+path,'r');
      const expected=Buffer.alloc(end-start+1);
      try {await handle.read(expected,0,expected.length,start);}finally{await handle.close();}
      record.rangeStatus=range.status;
      record.range=range.headers.get('Content-Range');
      record.exactBytes=actual.equals(expected);
    }
    results.push(record);
  }
}));
const app=await fetch(origin+'/app.js').then(r=>r.arrayBuffer());
const hash=data=>createHash('sha256').update(Buffer.from(data)).digest('hex');
const report={origin,checkedAt:new Date().toISOString(),appMatchesLocal:hash(app)===hash(await readFile('public/app.js')),results:results.sort((a,b)=>a.path.localeCompare(b.path))};
await writeFile('output/game-recovery-live.json',JSON.stringify(report,null,2));
const failed=results.filter(r=>r.status!==200||(r.rangeStatus&& (r.rangeStatus!==206||!r.exactBytes)));
console.log(JSON.stringify({checked:results.length,largeRanges:results.filter(r=>r.rangeStatus).length,appMatchesLocal:report.appMatchesLocal,failed},null,2));
if(failed.length||!report.appMatchesLocal)process.exitCode=1;
