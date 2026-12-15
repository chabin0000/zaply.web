import {installMinecraftControls, MINECRAFT_CONTROLS_CSS} from './minecraft-controls.js';
// The owned 1.12.2 runtime runs in a GAS-owned srcdoc, never a remote game page.
export function createMinecraftDocument(assetOrigin) {
  const origin = new URL(assetOrigin).origin;
  if (!/^https?:\/\//.test(origin)) throw Error('잘못된 게임 파일 주소입니다.');
  const base = `${origin}/games/minecraft/`;
  const policy = `default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: ${origin}; style-src 'unsafe-inline'; img-src blob: data: ${origin}; media-src blob: data: ${origin}; connect-src blob: data: ${origin} wss://relay.deev.is wss://relay.lax1dude.net wss://relay.shhnowisnottheti.me; worker-src blob:; frame-src 'none'; object-src 'none'; base-uri ${origin}; form-action 'none'`;
  // Escape attributes even though callers supply the configured first-party origin.
  const attr = value => value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
  return `<!doctype html><html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${attr(policy)}">
<base href="${attr(base)}"><title>Minecraft 1.12.2 · ZAPLY</title>
<style>html,body,#game_frame{width:100%;height:100%;margin:0;overflow:hidden;background:#111;color:#fff;font:16px system-ui}#game_frame{position:absolute;inset:0}.loading{height:100%;display:grid;place-content:center;text-align:center}${MINECRAFT_CONTROLS_CSS}</style>
<script>
window.eaglercraftXOpts={container:"game_frame",worldsDB:"zaply-minecraft-1-12",
 assetsURI:[{url:${JSON.stringify(base+'assets-u3.epk')}},{url:${JSON.stringify(base+'languages-u3.epk')},path:"assets/minecraft/lang/"}],
 relays:[{addr:"wss://relay.deev.is/",comment:"relay #1",primary:true},{addr:"wss://relay.lax1dude.net/",comment:"relay #2"},{addr:"wss://relay.shhnowisnottheti.me/",comment:"relay #3"}]};
function showFailure(){document.getElementById('game_frame').textContent='게임 파일을 불러오지 못했습니다. 페이지를 새로고침한 뒤 다시 실행해 주세요.';}
addEventListener('message', async event => {
  if (event.source !== parent || event.origin !== window.origin || event.data?.source !== "zaply-shell" || event.data.type !== "prepare-exit") return;
  const reply = { source: "zaply-runtime", requestId: event.data.requestId };
  try {
    await window.ZAPLY_MINECRAFT_ENGINE?.saveAndQuit();
    parent.postMessage({ ...reply, type: "exit-ready" }, window.origin);
  } catch (error) {
    parent.postMessage({ ...reply, type: "exit-error", message: String(error.message || error) }, window.origin);
  }
});
</script>
<script src="${attr(base)}classes-chromebook-v2.js" onerror="showFailure()"></script>
<script>addEventListener('load',()=>{(${installMinecraftControls.toString()})();try{if(typeof main==='function')main();else showFailure();}catch(error){showFailure();console.error(error);}});</script>
</head><body><div id="game_frame"><div class="loading"><p>Minecraft 1.12.2 준비 중…</p><small>크롬북 성능 모드로 게임 파일을 불러오고 있습니다.</small></div></div></body></html>`;
}
