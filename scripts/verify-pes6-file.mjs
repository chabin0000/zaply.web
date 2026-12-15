import {createReadStream} from 'node:fs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const path='/games/ports/pes-6/game.pak';
const hash=createHash('sha256');let localBytes=0;
for await(const bytes of createReadStream('public'+path)){hash.update(bytes);localBytes+=bytes.length;}
const response=await fetch('https://zaply-access.suhang-moa-2026.workers.dev'+path);
const remoteHash=createHash('sha256');let remoteBytes=0;
for await(const bytes of response.body){remoteHash.update(bytes);remoteBytes+=bytes.length;}
const report={path,status:response.status,localBytes,remoteBytes,hashMatches:hash.digest('hex')===remoteHash.digest('hex')};
await writeFile('output/pes6-file-validation.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(response.status!==200||localBytes!==remoteBytes||!report.hashMatches)process.exitCode=1;
