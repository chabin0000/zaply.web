const engine = document.querySelector('#engine');
const launcher = document.querySelector('#launcher');
const change = document.querySelector('#change-engine');
const status = document.querySelector('#status');
const play = document.querySelector('#play');

async function launch(mode) {
  play.disabled = true;
  try {
    const request = indexedDB.open('zaply-minecraft-storage-check', 1);
    await new Promise((resolve, reject) => {
      request.onsuccess = () => { request.result.close(); resolve(); };
      request.onerror = () => reject(request.error);
    });
    // Persistence is a best-effort request; the game can still save in ordinary IndexedDB.
    navigator.storage?.persist?.().catch(() => {});
    engine.src = new URL(mode === 'wasm' ? './wasm.html' : './js.html', location.href).href;
    launcher.hidden = true;
    engine.hidden = false;
    change.hidden = false;
    engine.addEventListener('load', () => engine.contentWindow?.focus(), { once: true });
  } catch {
    status.textContent = '브라우저 저장소를 사용할 수 없습니다. 일반 창에서 열고 사이트 데이터 저장을 허용해주세요.';
  } finally { play.disabled = false; }
}
play.addEventListener('click', () => launch('js'));
document.querySelector('#compatibility').addEventListener('click', () => launch('js'));
change.addEventListener('click', () => {
  if (!confirm('먼저 게임 메뉴에서 저장 후 나가기를 눌렀나요? 실행 방식을 바꾸면 현재 게임이 종료됩니다.')) return;
  engine.src = 'about:blank'; engine.hidden = true; change.hidden = true; launcher.hidden = false;
});
