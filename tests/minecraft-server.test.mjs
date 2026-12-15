import test from 'node:test';import assert from 'node:assert/strict';import {handleMinecraftSocket} from '../worker/src/minecraft-socket.js';
const env={MINECRAFT_UPSTREAM:'https://antivirus-grace-amounts-vector.trycloudflare.com/'};
test('Minecraft endpoint requires a websocket and rejects arbitrary upstreams',async()=>{
 assert.equal((await handleMinecraftSocket(new Request('https://zaply.local/v1/minecraft/multiplayer'),env)).status,426);
 const request=new Request('https://zaply.local/v1/minecraft/multiplayer',{headers:{Upgrade:'websocket'}});
 assert.equal((await handleMinecraftSocket(request,{MINECRAFT_UPSTREAM:'http://127.0.0.1/'})).status,503);
});
test('Minecraft proxy preserves handshake while dropping application credentials',async()=>{
 const request=new Request('https://zaply.local/v1/minecraft/multiplayer?target=evil',{headers:{Upgrade:'websocket',Origin:'null',Cookie:'private=value',Authorization:'Bearer private','Sec-WebSocket-Protocol':'binary'}});
 const response=await handleMinecraftSocket(request,env,async upstream=>{
 assert.equal(upstream.url,env.MINECRAFT_UPSTREAM);assert.equal(upstream.headers.get('Origin'),'null');assert.equal(upstream.headers.get('Sec-WebSocket-Protocol'),'binary');assert.equal(upstream.headers.has('Cookie'),false);assert.equal(upstream.headers.has('Authorization'),false);return new Response('ok');});assert.equal(response.status,200);
});
test('Minecraft reports unavailable when the home tunnel is offline',async()=>{
 const response=await handleMinecraftSocket(new Request('https://zaply.local/v1/minecraft/multiplayer',{headers:{Upgrade:'websocket'}}),env,async()=>{throw Error('offline');});assert.equal(response.status,503);
});

import {registerMinecraftHost} from '../worker/src/minecraft-socket.js';
test('Minecraft host registration requires the private host key and validates its tunnel',async()=>{
 const secretEnv={MINECRAFT_HOST_KEY:'private-test-key',DB:{prepare(){throw Error('must not write');}}};
 assert.equal((await registerMinecraftHost(new Request('https://zaply.local/v1/minecraft/host',{method:'POST',body:'{}'}),secretEnv)).status,401);
 assert.equal((await registerMinecraftHost(new Request('https://zaply.local/v1/minecraft/host',{method:'POST',headers:{Authorization:'Bearer private-test-key'},body:JSON.stringify({upstream:'https://evil.example/'})}),secretEnv)).status,400);
 let saved;const registered=await registerMinecraftHost(new Request('https://zaply.local/v1/minecraft/host',{method:'POST',headers:{Authorization:'Bearer private-test-key'},body:JSON.stringify({upstream:env.MINECRAFT_UPSTREAM})}),{...secretEnv,DB:{prepare(){return {bind(...values){saved=values;return {async run(){}};}};}}});assert.equal(registered.status,200);assert.equal(saved[0],env.MINECRAFT_UPSTREAM);
});
test('Minecraft player address follows the newly registered tunnel after a restart',async()=>{
 const next='https://new-tunnel-name.trycloudflare.com/';
 await handleMinecraftSocket(new Request('https://zaply.local/v1/minecraft/multiplayer',{headers:{Upgrade:'websocket'}}),{...env,DB:{prepare(){return {async first(){return {upstream:next};}};}}},async request=>{assert.equal(request.url,next);return new Response('ok');});
});
