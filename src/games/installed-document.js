export const INSTALLED_ASSET_ORIGIN = "https://zaply-access.suhang-moa-2026.workers.dev";
const multiplayerEndpoints = new Map([
  ["minecraft-26-3", "wss://zaply-access.suhang-moa-2026.workers.dev/v1/minecraft/multiplayer"],
  ["among-us", "https://nostaligafun.pages.dev/among wss://nostaligafun.pages.dev/among"],
]);

export function createInstalledGameDocument(html, { id, entry, parentOrigin, assetOrigin = INSTALLED_ASSET_ORIGIN, workers = {} }) {
  if(!/^[a-z0-9-]+$/.test(id)||entry!==`/games/ports/${id}/index.html`)throw Error("등록되지 않은 게임 설치 경로입니다.");
  if(!/^https?:\/\//.test(assetOrigin)||new URL(assetOrigin).origin!==assetOrigin)throw Error("잘못된 게임 파일 origin입니다.");
  const base=new URL(`./games/ports/${id}/`,assetOrigin+"/").href;
  if(!/^https?:\/\//.test(parentOrigin)||new URL(parentOrigin).origin!==parentOrigin)throw Error("잘못된 홈 화면 origin입니다.");
  const config=JSON.stringify({id,base,parentOrigin,workers}).replaceAll("<","\\u003c");
  const endpoint = multiplayerEndpoints.get(id);
  const multiplayer = endpoint ? " " + endpoint : "";
  const policy=`default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: data: ${assetOrigin}; style-src 'unsafe-inline' ${assetOrigin}; connect-src blob: data: ${assetOrigin}${multiplayer}; img-src blob: data: ${assetOrigin}; media-src blob: data: ${assetOrigin}; font-src blob: data: ${assetOrigin}; worker-src blob: data:; frame-src 'none'; object-src 'none'; base-uri ${assetOrigin}; form-action 'none'`;
  const setup=`<base href="${base}"><meta http-equiv="Content-Security-Policy" content="${policy}"><script>window.ZAPLY_INSTALLED_GAME=${config};<\/script><script src="${assetOrigin}/games/ports/save-runtime.js"></script><script src="${assetOrigin}/games/ports/shell.js"></script>`;
  const result=String(html)
    .replace(/<base\b[^>]*>/gi,"")
    .replace(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/gi,"")
    .replace(/<script\b[^>]*src=["'](?:https?:)?\/\/[^"']+["'][^>]*>[\s\S]*?<\/script>/gi,"")
    .replace(/<link\b[^>]*href=["'](?:https?:)?\/\/[^"']+["'][^>]*>/gi,"")
    .replace(/((?:src|href|poster)\s*=\s*["'])\/(?!\/)([^"']*)/gi,(_,a,p)=>a+base+p);
  return result.replace(/<head(?:\s[^>]*)?>/i,head=>head+setup);
}
