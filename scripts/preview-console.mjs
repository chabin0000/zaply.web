import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";

const base = resolve("public");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (pathname === "/__qa/mobile") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      response.end('<!doctype html><html><head><title>ZAPLY mobile QA</title></head><body style="margin:0;background:#ddd"><iframe title="390 × 844 모바일 홈 검증" src="/" style="border:0;width:390px;height:844px;display:block"></iframe></body></html>');
      return;
    }
    let file = resolve(base, `.${pathname}`);
    if (file !== base && !file.startsWith(base + sep)) { response.writeHead(403).end(); return; }
    if (["/", "/settings", "/shop", "/library", "/rankings", "/notices/game-requests", "/collection/flash"].includes(pathname) || /^\/(?:game|play)\/[^/]+$/.test(pathname)) file = resolve(base, "index.html");
    if ((await stat(file)).isDirectory()) file = resolve(file, "index.html");
    response.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    response.end(await readFile(file));
  } catch { response.writeHead(404).end("Not found"); }
}).listen(4180, "127.0.0.1", () => console.log("ZAPLY console preview: http://127.0.0.1:4180"));
