import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve('public');
const types = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    let path = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!path.startsWith(root + sep) && path !== root) { response.writeHead(403).end(); return; }
    if (url.pathname === '/' || url.pathname.startsWith('/game/')) path = resolve(root, 'index.html');
    else if ((await stat(path)).isDirectory()) path = resolve(path, 'index.html');
    const info = await stat(path);
    response.writeHead(200, { 'Content-Type':types[extname(path)] || 'application/octet-stream', 'Content-Length':info.size, 'Cache-Control':'no-cache' });
    if(request.method === 'HEAD') response.end(); else createReadStream(path).pipe(response);
  } catch { response.writeHead(404).end('Not found'); }
}).listen(4174,'127.0.0.1',()=>console.log('Minecraft preview: http://127.0.0.1:4174/game/minecraft'));
