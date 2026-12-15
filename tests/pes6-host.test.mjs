import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// Exercise the actual host callback consumed by the bundled WASM, rather
// than a second copy of its host-selection logic.
const glue=await readFile('public/games/ports/pes-6/PES6Recomp.js','utf8');
const callback=glue.slice(glue.indexOf('42454188:')+'42454188:'.length,glue.indexOf('42454313:')).trim().replace(/,$/,'');
const base='https://zaply-access.suhang-moa-2026.workers.dev/games/ports/pes-6/';
function engineHost(hostname,installed){
 let result;
 const scope={location:{hostname},ZAPLY_INSTALLED_GAME:installed,stringToUTF8:(text,pointer,size)=>{assert.equal(pointer,123);assert.equal(size,256);result=text;}};
 vm.runInNewContext('('+callback+')(123)',scope);
 return result;
}
test('PES6 selects the web startup path on its Worker and the registered GAS document',()=>{
 assert.equal(engineHost('zaply-access.suhang-moa-2026.workers.dev'),'localhost');
 assert.equal(engineHost('example-script.googleusercontent.com',{id:'pes-6',base}),'localhost');
});
test('PES6 preserves the host on unrelated sites and documents',()=>{
 for(const host of ['localhost','127.0.0.1','pes6.optijuegos.net','other.invalid'])assert.equal(engineHost(host),host);
 assert.equal(engineHost('other.invalid',{id:'gta-iii',base}),'other.invalid');
 assert.equal(engineHost('other.invalid',{id:'pes-6',base:'https://other.invalid/'}),'other.invalid');
});
