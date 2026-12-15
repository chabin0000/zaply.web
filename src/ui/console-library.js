import { createInstalledGameDocument } from "../games/installed-document.js";
import { createMinecraftDocument } from "../games/minecraft-document.js";
import { assetUrl } from "../services/assets.js";
import { COLLECTION_GAMES, orderedCollectionGames } from "../domain/console-catalog.js";
import { gameCover } from "./game-covers.js";
import { escapeMarkup as esc } from "./console-state.js";
import { RECENT_KEY } from "../blocks/services/recent.js";
import { enterConsoleScreen, launchConsoleItem, playConsoleSound } from "./console-home.js";
const storage = () => { try { return localStorage; } catch { return null; } };

export function mountFlashCollection(root, { navigate }) {
  const abort = new AbortController(); const signal = abort.signal;
  root.innerHTML = `<section class="nx-collection" aria-labelledby="flash-title"><header class="nx-collection-header"><button class="nx-back" aria-label="홈으로 돌아가기"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div><p class="nx-eyebrow">ZAPLY / THE COMPLETE ARCHIVE</p><h1 id="flash-title">Flash Games<span>${COLLECTION_GAMES.length}</span></h1></div><div class="nx-collection-mark" aria-hidden="true">${gameCover({art:"flash"})}</div></header><div class="nx-collection-intro"><p>작은 화면 속, 커다란 모험.</p><span>기존 ZAPLY 게임 전체 · 최근 플레이 순서</span></div><div class="nx-flash-grid">${orderedCollectionGames(storage()).map((game, index) => `<button class="nx-flash-card" data-flash-id="${game.id}" style="--card-index:${index}" aria-label="${esc(game.title)} 실행"><span class="nx-flash-art">${gameCover(game)}</span><span class="nx-flash-caption"><span class="nx-flash-number">${String(index + 1).padStart(2,"0")}</span><strong>${esc(game.title)}</strong><span aria-hidden="true">▶</span></span></button>`).join("")}</div><footer class="nx-collection-footer"><span>FLASH GAMES / ${COLLECTION_GAMES.length} CLASSICS</span><span><kbd>Esc</kbd> 홈으로</span></footer></section>`;
  const back = () => { playConsoleSound("back"); navigate("/"); };
  root.querySelector(".nx-back").addEventListener("click", back, {signal});
  const cards = [...root.querySelectorAll("[data-flash-id]")];
  let selected = cards[0];
  cards.forEach(card => {
    card.addEventListener("focus", () => { selected = card; playConsoleSound(); }, {signal});
    card.addEventListener("click", () => { void launchConsoleItem(card, COLLECTION_GAMES.find(game => game.id === card.dataset.flashId), navigate); }, {signal});
  });
  document.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape" || event.key.toLowerCase() === "b") { event.preventDefault(); back(); return; }
    const index = cards.indexOf(selected);
    const columns = Math.max(1, getComputedStyle(root.querySelector(".nx-flash-grid")).gridTemplateColumns.split(" ").length);
    const offsets = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-columns, ArrowDown:columns};
    if (event.key in offsets) { event.preventDefault(); selected = cards[Math.max(0, Math.min(cards.length-1, index + offsets[event.key]))]; selected.focus({preventScroll:true}); selected.scrollIntoView({block:"nearest",behavior:document.documentElement.dataset.consoleMotion === "reduced" ? "instant" : "smooth"}); }
    if (event.key.toLowerCase() === "a") { event.preventDefault(); selected.click(); }
  }, {signal});
  window.addEventListener("storage", event => { if (event.key === RECENT_KEY) orderedCollectionGames(storage()).forEach(game => root.querySelector(".nx-flash-grid").append(cards.find(card => card.dataset.flashId === game.id))); }, {signal});
  enterConsoleScreen(root.querySelector(".nx-collection"));
  return () => abort.abort();
}

export function mountRemoteGame(root, { game, navigate }) {
  if(game.mode === "navigation") {
    root.innerHTML = `<section class="nx-window-stage"><h1>${esc(game.title)}</h1><a class="nx-primary" href="${esc(game.url)}" target="_top">자플레이 사이트로 이동</a><button class="nx-secondary" data-navigation-home>홈으로 돌아가기</button></section>`;
    root.querySelector("[data-navigation-home]").addEventListener("click",()=>navigate("/"));
    return ()=>{root.innerHTML="";};
  }
  const abort = new AbortController(); const signal = abort.signal;
  root.innerHTML = `<section class="nx-remote-player" aria-label="${esc(game.title)} 실행 화면"><header class="nx-player-bar"><button class="nx-player-home" aria-label="홈으로 돌아가기">⌂ <span>홈</span></button><strong>${esc(game.title)}</strong><button class="nx-player-fullscreen" aria-label="게임 전체 화면">전체 화면 ⛶</button></header><div class="nx-embed-note">${esc(game.note)}</div><div class="nx-embed-stage"><p class="nx-embed-loading" role="status">ZAPLY 안에서 게임을 준비하고 있습니다…</p><iframe title="${esc(game.title)}" allow="autoplay; fullscreen; gamepad" allowfullscreen sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-downloads allow-forms"></iframe></div></section>`;
  const frame = root.querySelector("iframe");
  const status = root.querySelector(".nx-embed-loading");
  let ready = false;
  let pendingExit;
  let exitRequest;
  const home = root.querySelector(".nx-player-home");
  const note = root.querySelector(".nx-embed-note");
  note.setAttribute("role", "status");
  function prepareExit() {
    if (!ready) return Promise.resolve();
    if (exitRequest) return exitRequest;
    home.disabled = true;
    home.querySelector("span").textContent = "저장 중…";
    note.textContent = "게임 저장 내용을 브라우저에 반영하는 중이에요.";
    exitRequest = new Promise((resolve, reject) => {
      const requestId = crypto.randomUUID();
      const finish = error => {
        clearTimeout(timeout);
        pendingExit = null;
        if (error) reject(new Error(error));
        else resolve();
      };
      const timeout = setTimeout(() => finish("저장이 지연되고 있어요. 게임 메뉴에서 저장한 뒤 다시 시도해 주세요."), 30_000);
      pendingExit = { requestId, finish };
      frame.contentWindow.postMessage({ source: "zaply-shell", type: "prepare-exit", requestId }, location.origin);
    }).catch(error => {
      exitRequest = undefined;
      note.textContent = `게임 저장을 마치지 못했어요. ${error.message}`;
      home.disabled = false;
      home.querySelector("span").textContent = "홈";
      throw error;
    });
    return exitRequest;
  }
  home.addEventListener("click", () => {
    playConsoleSound("back");
    void navigate("/");
  }, {signal});
  root.querySelector(".nx-player-fullscreen").addEventListener("click", () => { void frame.requestFullscreen?.().catch(()=>{}); frame.focus(); }, {signal});
  frame.addEventListener("load", () => {
    if (!frame.hasAttribute("srcdoc")) return;
    if (game.mode === "native") ready = true;
    status.remove();
  }, {signal});
  if (game.mode === "native") {
    frame.srcdoc = createMinecraftDocument(new URL(assetUrl(game.entry)).origin);
  }
  window.addEventListener("message", event => {
    if(event.source !== frame.contentWindow || event.origin !== location.origin || event.data?.source !== "zaply-runtime") return;
    if (event.data.type === "ready") { ready = true; status.remove(); }
    if(["exit-ready","exit-error"].includes(event.data.type) && pendingExit?.requestId === event.data.requestId) pendingExit.finish(event.data.type === "exit-error" ? event.data.message : null);
  }, {signal});
  if (game.mode !== "native") (async()=>{
    try {
      const entryUrl = new URL(assetUrl(game.entry));
      const response=await fetch(entryUrl,{signal,cache:"no-store"});
      if(!response.ok)throw Error("설치된 게임 문서를 읽지 못했습니다. ("+response.status+")");
      const workers={};
      if(game.id === "skate-3") {
        const worker=await fetch(new URL("mods-worker.js",entryUrl),{signal});
        if(!worker.ok)throw Error("게임 워커 파일을 읽지 못했습니다.");
        workers["mods-worker.js"]=await worker.text();
      }
      const html=await response.text();if(signal.aborted)return;
      frame.srcdoc=createInstalledGameDocument(html,{id:game.id,entry:game.entry,parentOrigin:location.origin,assetOrigin:entryUrl.origin,workers});
    }catch(error){if(!signal.aborted){status.textContent=error.message;status.setAttribute("role","alert");}}
  })();
  const timer = setTimeout(() => { if(status.isConnected) status.textContent = "대용량 게임 파일을 읽고 있습니다. 이 화면에서 기다려 주세요."; }, 15000);
  enterConsoleScreen(root.querySelector(".nx-remote-player"));
  return Object.assign(() => {
    abort.abort();
    pendingExit?.finish();
    clearTimeout(timer);
    frame.remove();
  }, { prepareExit, path: game.route });
}
