export const minecraftUpstreamAllowed=value=>/^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/$/.test(value||'');
export async function registerMinecraftHost(request,env){
 if(request.method!=='POST')return new Response('Method not allowed',{status:405});
 const supplied=request.headers.get('Authorization')||'';
 const expected='Bearer '+env.MINECRAFT_HOST_KEY;
 let different=supplied.length^expected.length;for(let i=0;i<expected.length;i++)different|=expected.charCodeAt(i)^(supplied.charCodeAt(i)||0);
 if(!env.MINECRAFT_HOST_KEY||different)return new Response('Unauthorized',{status:401});
 if(Number(request.headers.get('Content-Length'))>1024)return new Response('Too large',{status:413});
 let data;try{const text=await request.text();if(text.length>1024)return new Response('Too large',{status:413});data=JSON.parse(text);}catch{return new Response('Invalid JSON',{status:400});}
 if(!minecraftUpstreamAllowed(data.upstream))return new Response('Invalid upstream',{status:400});
 await env.DB.prepare('INSERT INTO minecraft_host(id,upstream,updated_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET upstream=excluded.upstream,updated_at=excluded.updated_at').bind(data.upstream,Date.now()).run();
 return new Response('Registered',{headers:{'Cache-Control':'no-store'}});
}
// Fixed registered host only: never accept a player-selected target or forward app credentials.
export async function handleMinecraftSocket(request,env,fetcher=fetch){
 if(request.method!=='GET')return new Response('Method not allowed',{status:405});
 if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('Eaglercraft WebSocket endpoint',{status:426});
 let upstream=env.MINECRAFT_UPSTREAM;
 if(env.DB){try{const current=await env.DB.prepare('SELECT upstream FROM minecraft_host WHERE id=1').first();if(current)upstream=current.upstream;}catch{return new Response('Server unavailable',{status:503});}}
 if(!minecraftUpstreamAllowed(upstream))return new Response('Server unavailable',{status:503});
 const headers=new Headers({Upgrade:'websocket',Origin:request.headers.get('Origin')||'https://script.google.com'});
 for(const name of ['Sec-WebSocket-Key','Sec-WebSocket-Version','Sec-WebSocket-Protocol'])if(request.headers.has(name))headers.set(name,request.headers.get(name));
 try{return await fetcher(new Request(upstream,{headers,redirect:'manual'}));}
 catch{return new Response('Minecraft server is offline',{status:503});}
}
