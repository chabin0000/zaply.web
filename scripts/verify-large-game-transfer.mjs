import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
const path='/games/ports/skate-3/skate3-game-data-2.zip';
const expected=createHash('sha256');let expectedBytes=0;
for await(const bytes of createReadStream('public'+path)){expected.update(bytes);expectedBytes+=bytes.length;}
const response=await fetch('https://zaply-access.suhang-moa-2026.workers.dev'+path);
const received=createHash('sha256');let receivedBytes=0;
for await(const bytes of response.body){received.update(bytes);receivedBytes+=bytes.length;}
const report={path,status:response.status,expectedBytes,receivedBytes,hashMatches:expected.digest('hex')===received.digest('hex')};
await writeFile('output/game-recovery-large-transfer.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(response.status!==200||expectedBytes!==receivedBytes||!report.hashMatches)process.exitCode=1;
