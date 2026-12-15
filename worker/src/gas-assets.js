import largeAssets from './large-assets.json' with {type:'json'};
import {serveChunkedAsset} from './chunked-assets.js';
const UPSTREAM = "https://zaplyhub.web.app";
const STATIC_PREFIXES = ["/app.js", "/blocks.js", "/chess.js", "/game-page.js", "/styles.css", "/blocks.css", "/chess.css", "/game-page.css", "/gun-mayhem-multiplayer.css", "/assets/", "/games/", "/flash/", "/ruffle/", "/chess/"];

export function isGasAssetRequest(request) {
  const path = new URL(request.url).pathname;
  return ["GET", "HEAD"].includes(request.method) && STATIC_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix));
}

export async function proxyGasAsset(request, fetcher = fetch, assets) {
  const url = new URL(request.url);
  const headers = new Headers();
  const range = request.headers.get("Range");
  if (range) headers.set("Range", range);
  // All games are bundled, including large archives stored as streaming chunks.
  const compressed = /^\/games\/minecraft\/classes-(?:u3|chromebook-v[12])\.js$/.test(url.pathname);
  const localUrl = new URL(request.url);
  if (compressed) localUrl.pathname += '.gz';
  const large=largeAssets[url.pathname];
  let upstream = assets ? (large ? await serveChunkedAsset(request,assets,large) : await assets.fetch(new Request(localUrl, {method:request.method, headers}))) : null;
  const bundled = Boolean(assets && large) || upstream?.ok;
  // A genuinely missing optional game resource must stay a 404. Falling back
  // after a local miss revives Firebase's quota error and stalls game loaders.
  if (!assets) upstream = await fetcher(new Request(`${UPSTREAM}${url.pathname}${url.search}`, { method: request.method, headers }));
  const responseHeaders = new Headers();
  for (const key of ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "Cache-Control", "ETag", "Last-Modified"]) {
    const value = upstream.headers.get(key);
    if (value) responseHeaders.set(key, value);
  }
  responseHeaders.set("Access-Control-Allow-Origin", "*");
  responseHeaders.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, ETag");
  responseHeaders.set("Cross-Origin-Resource-Policy", "cross-origin");
  if (bundled && compressed) {
    responseHeaders.set('Content-Type', 'text/javascript; charset=utf-8');
    responseHeaders.set('Content-Encoding', 'gzip');
  }
  if (url.pathname.startsWith("/games/minecraft/")) {
    // The game runs locally inside GAS, with same-origin Blob workers and persistent worlds.
    responseHeaders.set("Content-Security-Policy", "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data: wss:; worker-src 'self' blob:; frame-src 'self'; frame-ancestors 'self' https://script.google.com https://*.googleusercontent.com; object-src 'none'; base-uri 'self'; form-action 'none'");
    if (/\.(?:epw|epk|js)$/.test(url.pathname) && /-u3\./.test(url.pathname)) responseHeaders.set("Cache-Control", "public, max-age=31536000, immutable");
  }
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders, ...(bundled && compressed ? {encodeBody:'manual'} : {}) });
}
