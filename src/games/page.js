import { readGuestName } from "../ui/console-state.js";
import { recordRecentlyPlayed } from "../blocks/services/recent.js";
import { createGameRun, loadGameLeaderboard, submitGameRun } from "./ranking-api.js";
import { mountGunMayhemMultiplayer } from "./gun-mayhem-multiplayer.js";
import { assetOrigin, assetUrl } from "../services/assets.js";
import { shouldHandleNavigation } from "../domain/catalog.js";

function ensureStyles() {
  if (document.querySelector('link[data-game-page-style]')) return;
  const link = document.createElement("link"); link.rel = "stylesheet"; link.href = assetUrl("/game-page.css"); link.dataset.gamePageStyle = "true"; document.head.append(link);
}

function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]); }
function go(path) { history.pushState({}, "", path); window.dispatchEvent(new PopStateEvent("popstate")); }
function formatDuration(ms) { const value = Math.max(0, Number(ms) || 0); return `${Math.floor(value / 60000)}:${String(Math.floor((value % 60000) / 1000)).padStart(2, "0")}.${String(Math.floor(value % 1000)).padStart(3, "0")}`; }
function metricText(game, payload) {
  if (["minesweeper", "solitaire"].includes(game.id)) return formatDuration(payload.timeMs ?? payload.completionTimeMs ?? payload.durationMs);
  return Number(payload.score || 0).toLocaleString();
}
function boardRows(game, rows, recordId) {
  const metric = (row) => ["minesweeper", "solitaire"].includes(game.id) ? formatDuration(row.primaryValue) : Number(row.primaryValue).toLocaleString();
  return (rows || []).map((row) => `<li${row.recordId === recordId ? ' class="your-run"' : ""}><b>#${row.rank}</b><span>${escapeHtml(row.displayName)}</span><strong>${metric(row)}${row.recordId === recordId ? " · YOUR RUN" : ""}</strong></li>`).join("") || "<li>아직 등록된 기록이 없습니다.</li>";
}

export function isAllowedSwfPath(value) {
  if (typeof value !== "string" || value.includes("..") || value.includes("\\")) return false;
  try { const url = new URL(value, "https://zaply.invalid"); return url.origin === "https://zaply.invalid" && url.pathname.startsWith("/flash/") && url.pathname.endsWith(".swf"); }
  catch { return false; }
}

export function createEmbeddedGameDocument(html, entryUrl, origin = assetOrigin()) {
  const baseHref = new URL("./", entryUrl).href;
  const escapedOrigin = JSON.stringify(origin).replaceAll("<", "\\u003c");
  const bootstrap = `<base href="${baseHref}"><script>(()=>{const origin=${escapedOrigin};const absolute=value=>typeof value==="string"&&/^\\/(?!\\/)/.test(value)?origin+value:value;const nativeFetch=window.fetch.bind(window);window.fetch=(input,init)=>nativeFetch(absolute(input),init);const nativeOpen=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(method,url,...rest){return nativeOpen.call(this,method,absolute(url),...rest)}})();<\/script>`;
  const rewriteAttribute = (_match, prefix, quote, path) => `${prefix}${quote}${origin}/${path}`;
  const rewritten = String(html)
    .replace(/((?:src|href|poster)\s*=\s*)(["'])\/(?!\/)([^"']*)/gi, rewriteAttribute)
    .replace(/((?:srcset)\s*=\s*)(["'])\/(?!\/)([^"']*)/gi, rewriteAttribute);
  if (/<head(?:\s[^>]*)?>/i.test(rewritten)) return rewritten.replace(/<head(?:\s[^>]*)?>/i, (head) => `${head}${bootstrap}`);
  return `<!doctype html><html><head>${bootstrap}</head><body>${rewritten}</body></html>`;
}

async function mountFlashPlayer(container, game) {
  if (!isAllowedSwfPath(game.swf)) throw new Error("등록되지 않은 SWF 경로입니다.");
  window.RufflePlayer = window.RufflePlayer || {};
  await new Promise((resolve, reject) => {
    const script = document.createElement("script"); script.src = assetUrl("/ruffle/ruffle.js?v=20260902"); script.onload = resolve; script.onerror = () => reject(new Error("Ruffle runtime을 불러오지 못했습니다.")); document.head.append(script);
  });
  const player = window.RufflePlayer.newest().createPlayer();
  player.style.width = `${game.flashWidth || 800}px`; player.style.height = `${game.flashHeight || 600}px`;
  container.append(player);
  // Ruffle resolves a replacement relative to the URL that requested it. Make
  // local mirrors absolute so an asset loaded by an old third-party host cannot
  // be sent back to that retired host.
  const flashUrlRewriteRules = (game.flashUrlRewriteRules || []).map(([source, target]) => [source, assetUrl(target)]);
  const isGunMayhem = game.id === "gun-mayhem-2";
  const cleanupMultiplayer = isGunMayhem ? mountGunMayhemMultiplayer({ wrap: container.parentElement, player }) : null;
  try {
    await player.ruffle().load({ url: assetUrl(game.swf), base: game.basePath ? assetUrl(game.basePath) : undefined, urlRewriteRules: flashUrlRewriteRules, parameters: game.parameters || {}, allowScriptAccess: isGunMayhem, autoplay: "on", unmuteOverlay: "visible" });
  } catch (error) {
    cleanupMultiplayer?.(); player.remove(); throw error;
  }
  player.focus();
  return () => { cleanupMultiplayer?.(); player.remove(); };
}

export function mountGamePage(root, { game, getAccessToken, navigate, returnTo = "/" }) {
  ensureStyles(); recordRecentlyPlayed(localStorage, game.id); document.title = `${game.title} · ZAPLY`;
  const hasRemoteRankings = game.rankings.length > 0; const hasLocalRankings = game.localRankings === true; const hasRankings = hasRemoteRankings || hasLocalRankings;
  const hasGunMayhemOnline = game.id === "gun-mayhem-2";
  root.innerHTML = `<section class="external-game-page"><div class="game-shell-bar"><button type="button" data-home>← ZAPLY</button><strong>${escapeHtml(game.title)}</strong><div class="game-shell-actions">${hasGunMayhemOnline ? '<button type="button" class="gun-online-trigger" data-online>ONLINE 1V1</button>' : ""}${hasRemoteRankings ? `<a href="/rankings?game=${encodeURIComponent(game.id)}" data-rankings>RANKINGS</a>` : ""}<button type="button" data-fullscreen>FULLSCREEN</button></div></div><div class="game-frame-wrap"><p class="game-loading">게임을 준비하고 있습니다…</p></div></section>`;
  const wrap = root.querySelector(".game-frame-wrap"); let iframe = null; let disposed = false; let ticket = null; let cleanupFlash = null; let resultShown = false;
  root.querySelector("[data-home]").textContent = returnTo === "/collection/flash" ? "← Flash Games" : "← ZAPLY";
  root.querySelector("[data-home]").addEventListener("click", () => navigate ? navigate(returnTo) : go(returnTo));
  if (returnTo === "/collection/flash") {
    const homeButton = document.createElement("button"); homeButton.type = "button"; homeButton.textContent = "⌂ 홈"; homeButton.setAttribute("aria-label", "홈으로 돌아가기");
    homeButton.addEventListener("click", () => navigate ? navigate("/") : go("/"));
    root.querySelector(".game-shell-actions").prepend(homeButton);
  }
  root.querySelector("[data-rankings]")?.addEventListener("click", (event) => { if (!shouldHandleNavigation(event)) return; event.preventDefault(); go(event.currentTarget.getAttribute("href")); });
  root.querySelector("[data-online]")?.addEventListener("click", () => {
    const openLobby = window.zaplyGunMayhemMultiplayer;
    if (typeof openLobby === "function") openLobby();
    else wrap.querySelector(".game-loading")?.replaceWith(Object.assign(document.createElement("p"), { className: "game-error", textContent: "온라인 메뉴를 준비하고 있습니다. 잠시 후 다시 눌러주세요." }));
  });
  async function requestGameFullscreen() {
    const target = game.type === "flash" ? wrap.querySelector("ruffle-player") : iframe;
    if (!target) return;
    try {
      if (document.fullscreenElement === target) { target.focus?.(); return; }
      // Ruffle은 shadow DOM 안의 canvas를 렌더링하므로 Flash 게임은 런타임 전용 전체화면을 먼저 사용한다.
      if (game.type === "flash") {
        const ruffle = target.ruffle?.();
        if (ruffle?.fullscreenEnabled) {
          ruffle.requestFullscreen();
          target.focus?.();
          return;
        }
      }
      if (document.fullscreenElement) await document.exitFullscreen?.();
      const request = target.requestFullscreen || target.webkitRequestFullscreen || target.msRequestFullscreen;
      const result = request?.call(target, { navigationUI: "hide" });
      if (result?.catch) await result.catch(() => undefined);
    } finally { target.focus?.(); }
  }
  root.querySelector("[data-fullscreen]").addEventListener("click", () => { void requestGameFullscreen(); });

  function showError(message) { wrap.innerHTML = `<div class="game-error"><strong>게임을 불러오지 못했습니다.</strong><p>${escapeHtml(message)}</p></div>`; }
  async function showResult(payload) {
    if (resultShown || !hasRankings || (!ticket && !hasLocalRankings)) return;
    resultShown = true;
    const localKey = `zaply.localBest.${game.id}.classic.v1`; const candidate = Number(payload.timeMs ?? payload.completionTimeMs ?? payload.score ?? 0); const previous = Number(localStorage.getItem(localKey)); const lowerWins = ["minesweeper", "solitaire"].includes(game.id); const isBest = !previous || (lowerWins ? candidate < previous : candidate > previous); if (candidate > 0 && isBest) localStorage.setItem(localKey, String(candidate));
    document.body.insertAdjacentHTML("beforeend", `<div class="result-modal" data-result-modal><section class="result-card"><p class="eyebrow">${payload.victory ? "VICTORY" : "GAME OVER"}</p><h2>${escapeHtml(game.title)}</h2><div class="result-metric">${metricText(game, payload)}</div>${isBest ? '<p class="eyebrow">LOCAL BEST</p>' : ""}<form class="record-form"><p>자플 프로필 <strong>${escapeHtml(readGuestName(localStorage) || "—")}</strong></p><p class="record-error"></p><div class="record-actions"><button class="primary" type="submit">SAVE RECORD</button><button type="button" data-skip>SKIP</button></div></form><div class="mini-board" hidden><h3>${hasLocalRankings ? "LOCAL TOP 5" : "TOP 5"}</h3><ol></ol></div></section></div>`);
    const modal = document.querySelector("[data-result-modal]"); const form = modal.querySelector("form");
    modal.querySelector("[data-skip]").addEventListener("click", () => modal.remove());
    form.addEventListener("submit", async (event) => {
      event.preventDefault(); const name = readGuestName(localStorage); if (!name) { form.querySelector(".record-error").textContent = "홈의 자플 프로필에서 이름을 설정해 주세요."; return; }
      const submit = form.querySelector('button[type="submit"]'); submit.disabled = true; form.querySelector(".record-error").textContent = "";
      try {
        if (hasLocalRankings) {
          const key = `zaply.localRankings.${game.id}.classic.v1`; let records = [];
          try { records = JSON.parse(localStorage.getItem(key) || "[]"); } catch { records = []; }
          const recordId = crypto.randomUUID(); records = [...records.filter((row) => typeof row?.displayName === "string" && Number.isFinite(row?.score)), { recordId, displayName: name.trim(), score: Number(payload.score) || 0, createdAt: Date.now() }].sort((a, b) => b.score - a.score || a.createdAt - b.createdAt).slice(0, 5);
          localStorage.setItem(key, JSON.stringify(records)); form.hidden = true; const board = modal.querySelector(".mini-board"); board.hidden = false; board.querySelector("ol").innerHTML = boardRows(game, records.map((row, index) => ({ ...row, rank: index + 1, primaryValue: row.score })), recordId); return;
        }
        const result = await submitGameRun(getAccessToken(), { runId: ticket.runId, gameId: game.id, modeId: "classic", seed: ticket.seed, gameVersion: ticket.gameVersion, displayName: name, ...payload });
        form.hidden = true; const board = modal.querySelector(".mini-board"); board.hidden = false; board.querySelector("ol").innerHTML = boardRows(game, result.top, result.recordId);
      } catch (error_) { form.querySelector(".record-error").textContent = error_.message; submit.disabled = false; }
    });
  }
  const onMessage = (event) => {
    if (event.origin !== location.origin || event.source !== iframe?.contentWindow || event.data?.source !== "zaply-game" || event.data?.type !== "result") return;
    showResult(event.data.payload || {});
  };
  window.addEventListener("message", onMessage);

  (async () => {
    try {
      if (game.type === "flash") {
        wrap.innerHTML = '<div class="flash-stage"></div>';
        const cleanup = await mountFlashPlayer(wrap.firstElementChild, game);
        if (disposed) cleanup();
        else cleanupFlash = cleanup;
        return;
      }
      if (hasRemoteRankings) {
        try { ticket = await createGameRun(getAccessToken(), game.id, "classic"); }
        catch { ticket = null; }
      }
      if (disposed) return;
      if (game.nativeFrame) {
        // A real, stable-origin document is required for IndexedDB world saves
        // and Blob workers. GAS srcdoc inherits a changing googleusercontent origin.
        iframe = document.createElement("iframe");
        iframe.className = "game-frame";
        iframe.title = game.title;
        iframe.src = assetUrl(game.entry);
        iframe.allow = "autoplay; fullscreen; gamepad";
        iframe.allowFullscreen = true;
        iframe.setAttribute("sandbox", "allow-scripts allow-same-origin allow-pointer-lock allow-downloads");
        iframe.addEventListener("load", () => { wrap.querySelector(".game-loading")?.remove(); });
        iframe.addEventListener("error", () => showError("게임 파일을 불러오지 못했습니다. 다시 시도하세요."));
        wrap.append(iframe);
        return;
      }
      const entryUrl = assetUrl(game.entry); const response = await fetch(entryUrl, { cache: "no-store" });
      if (!response.ok) throw new Error(`게임 문서를 가져오지 못했습니다. (${response.status})`);
      const url = new URL(game.entry.replace(/index\.html$/, ""), assetOrigin()); url.searchParams.set("v", "20260822-tower-start-fix"); if (ticket) { url.searchParams.set("runId", ticket.runId); url.searchParams.set("seed", ticket.seed); }
      const gameDocument = createEmbeddedGameDocument(await response.text(), url.href);
      if (disposed) return;
      iframe = document.createElement("iframe"); iframe.className = "game-frame"; iframe.title = game.title; iframe.srcdoc = gameDocument; iframe.allow = "fullscreen"; iframe.allowFullscreen = true; iframe.setAttribute("allowfullscreen", ""); iframe.setAttribute("sandbox", "allow-scripts allow-same-origin allow-pointer-lock"); iframe.addEventListener("load", () => { wrap.querySelector(".game-loading")?.remove(); iframe.contentWindow?.focus(); }); iframe.addEventListener("error", () => showError("게임 asset을 확인하세요.")); wrap.append(iframe);
    } catch (error) { if (!disposed) showError(error.message); }
  })();
  return () => { disposed = true; window.removeEventListener("message", onMessage); cleanupFlash?.(); iframe?.remove(); document.querySelector("[data-result-modal]")?.remove(); document.title = "ZAPLY"; root.innerHTML = ""; };
}

export { loadGameLeaderboard };
