import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {serveChunkedAsset} from '../worker/src/chunked-assets.js';

const source=Uint8Array.from({length:23},(_,i)=>i);
const file={size:source.length,chunkSize:8,parts:['/0.bin','/1.bin','/2.bin']};
function assets(honorRange=true) {
  return {async fetch(request) {
    const index=Number(new URL(request.url).pathname.slice(1,2));
    let bytes=source.slice(index*8,(index+1)*8);
    const match=/bytes=(\d+)-(\d+)/.exec(request.headers.get('Range'));
    if(honorRange) bytes=bytes.slice(Number(match[1]),Number(match[2])+1);
    return new Response(bytes,{status:honorRange?206:200});
  }};
}
async function response(range,method='GET',honorRange=true) {
  return serveChunkedAsset(new Request('https://assets.test/game.pak',{method,headers:range?{Range:range}:{}}),assets(honorRange),file);
}
test('large game files stream every chunk with exact original bytes',async()=>{
  const r=await response();
  assert.equal(r.status,200);
  assert.equal(r.headers.get('Content-Length'),'23');
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()),source);
});
test('ranges across chunk boundaries work with partial or full asset responses',async()=>{
  for(const honorRange of [true,false]) {
    const r=await response('bytes=6-18','GET',honorRange);
    assert.equal(r.status,206);
    assert.equal(r.headers.get('Content-Range'),'bytes 6-18/23');
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()),source.slice(6,19));
  }
});
test('suffix, open ended and clamped ranges preserve archive bytes',async()=>{
  for(const [range,expected] of [['bytes=-4',source.slice(-4)],['bytes=20-',source.slice(20)],['bytes=20-99',source.slice(20)]]) {
    const r=await response(range);
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()),expected);
  }
});
test('invalid ranges return 416 and HEAD never downloads a payload',async()=>{
  for(const range of ['bytes=23-','bytes=8-2','bytes=-0','bytes=0-2,4-6','bytes=-']) assert.equal((await response(range)).status,416);
  const r=await serveChunkedAsset(new Request('https://assets.test/game.pak',{method:'HEAD'}),{fetch(){throw Error('HEAD must not fetch chunks');}},file);
  assert.equal(r.headers.get('Content-Length'),'23');
  assert.equal(await r.text(),'');
});

test('full asset responses use native range slicing instead of reading a large prefix in JavaScript',async()=>{
  const previous=globalThis.caches;
  let stored=false,readerCalls=0;
  globalThis.caches={default:{
    async put(request,response){
      assert.equal(response.headers.get('Content-Length'),'8');
      assert.equal(new URL(request.url).searchParams.get('__asset_etag'),'chunk-v1');
      stored=true;
    },
    async match(request){
      if(!stored)return undefined;
      assert.equal(request.headers.get('Range'),'bytes=6-7');
      return new Response(source.slice(6,8),{status:206});
    }
  }};
  try {
    const r=await serveChunkedAsset(new Request('https://assets.test/game.pak',{headers:{Range:'bytes=6-7'}}),{
      async fetch(request){
        assert.equal(request.headers.get('Accept-Encoding'),'identity');
        const r=new Response(source.slice(0,8),{headers:{ETag:'chunk-v1'}});
        const getReader=r.body.getReader.bind(r.body);
        r.body.getReader=(...args)=>{readerCalls++;return getReader(...args);};
        return r;
      }
    },file);
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()),source.slice(6,8));
    assert.equal(stored,true);
    assert.equal(readerCalls,0);
  } finally {if(previous===undefined)delete globalThis.caches;else globalThis.caches=previous;}
});
test('home never opens patch notes automatically on entry',async()=>{
  const home=await readFile('src/ui/console-home.js','utf8');
  assert.doesNotMatch(home,/openPatchNotes\([^;]*auto\s*:\s*true/);
  assert.match(home,/dataset\.homeItem === "news"/);
});
