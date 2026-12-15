import test from 'node:test';
import assert from 'node:assert/strict';
import { handleNoticeRoute } from '../worker/src/notice-route.js';
const url='https://example.com/v1/notices/game-requests/comments';
test('notice comments reject unsigned posts and invalid inputs before storage',async()=>{
 const post = body => new Request(url,{method:'POST',body:JSON.stringify(body)});
 assert.equal((await handleNoticeRoute(post({nickname:'a',body:'b'}),{},async()=>false)).status,401);
 for(const body of [{nickname:'',body:'b'},{nickname:'a',body:' '},{nickname:'a',body:'x'.repeat(1001)}]) assert.equal((await handleNoticeRoute(post(body),{},async()=>true)).status,400);
});
test('notice comments paginate public rows and atomically limit repeated posts',async()=>{
 let values;
 const env = { DB: { prepare() { return { bind(...args) { values = args; return { all: async () => ({ results: Array.from({ length: 51 }, (_, i) => ({ id: String(i) })) }), run: async () => ({ meta: { changes: 0 } }) }; } }; } } };
 const page=await (await handleNoticeRoute(new Request(url+'?before=123'),env,async()=>true)).json();
 assert.equal(page.comments.length,50); assert.equal(page.hasMore,true); assert.equal(values[1],123);
 const result=await handleNoticeRoute(new Request(url,{method:'POST',body:JSON.stringify({nickname:'hello',body:'game'})}),env,async()=>true);
 assert.equal(result.status,429);
});
