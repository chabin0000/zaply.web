import { mountNoticePage } from "./ui/notice-page.js";
import { headerMarkup } from "./ui/header.js";
import { leaderboardMarkup, rankingsMarkup, resolveRanking } from "./domain/rankings.js";
import { routePathname, searchGames, shouldHandleNavigation } from "./domain/catalog.js";
import { loadLeaderboard } from "./blocks/services/api.js";
import { GAMES, getGameByRoute } from "./domain/games.js";
import { loadChessLeaderboard, loadGameLeaderboard } from "./games/ranking-api.js";
import { NOTICE_ID, acknowledgeNotice, noticeMarkup, shouldShowNotice } from "./services/notice.js";
import { readRecentlyPlayed, recordRecentlyPlayed } from "./blocks/services/recent.js";
import { assetUrl } from "./services/assets.js";
import { mountConsoleHome, mountConsoleSettings } from "./ui/console-home.js";
import { mountFlashCollection, mountRemoteGame } from "./ui/console-library.js";
import { getRemoteGame } from "./domain/console-catalog.js";
import { SUGGESTIONS_ROUTE, SUGGESTIONS_TITLE } from "./domain/suggestions.js";
import { mountConsoleShop } from "./ui/console-shop.js";
import { needsGuestName, PROFILE_UPDATED } from "./ui/console-state.js";
import { showGuestNameSetup } from "./ui/guest-name.js";
import { showDailyRoulette } from "./ui/daily-roulette.js";
import { attendanceDate } from "./domain/daily-roulette.js";
import { readAttendance, WAGER_GUEST_KEY } from "./services/game-money.js";
import { createAnonymousSession as syncBlocksWallet } from "./blocks/services/api.js";

const games = GAMES;

const ACCESS_API = "https://zaply-access.suhang-moa-2026.workers.dev";
// Apps Script owns the document URL, while game modules live behind the
// Worker. Keep every deferred game-module import on that asset origin.
const home = document.querySelector("#home");
const header = document.querySelector("#site-header");
const homePage = document.querySelector("#home-page");
const pageContent = document.querySelector("#page-content");
const guestStyles = document.createElement("link");
guestStyles.rel = "stylesheet";
guestStyles.href = assetUrl("/assets/zaply-guest.css");
document.head.append(guestStyles);
const guestStorage = (() => { try { return localStorage; } catch { return null; } })();
const openDaily = () => showDailyRoulette(guestStorage);
let accessToken = null;
let mountedGame = null;
let routeVersion = 0;
let hasRendered = false;
async function navigate(path) {
  history.pushState({ collection: currentPath() === "/collection/flash" && Boolean(getGameByRoute(new URL(path, location.href).pathname)) }, "", path);
  await renderRoute();
  scrollToRoute();
}

function scrollToRoute() {
  const behavior = document.documentElement.dataset.consoleMotion === "reduced" ? "instant" : "smooth";
  const target = location.hash && document.getElementById(location.hash.slice(1));
  if (target) target.scrollIntoView({ behavior, block: "start" });
  else window.scrollTo({ top: 0, behavior });
}

const escapeHtml = (value) => value.replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]);
let artSequence = 0;
const currentPath = () => routePathname(location.pathname, Boolean(globalThis.ZAPLY_ASSET_ORIGIN));

function artMarkup(game) {
  const [a, b, c] = game.colors;
  const gradientId = `game-gradient-${++artSequence}`;
  const labels = { blocks: "▦", chess: "♞", grid: "▦", number: "2048", mine: "✹", snake: "〰", ball: "●", card: "♠", skull: "☠", gun: "✦", soccer: "1v1", dumpling: "●", fire: "◇", prison: "▣", dad: "✹", mario: "M", war: "⚔", tower: "▥", zombie: "☠", fight: "✹", raid: "◉", mario63: "M63", murder: "♛", birds: "●", sword: "⚔", adventure: "★" };
  labels.drive = "🚗";
  labels.minecraft = "▣";
  return `<svg class="game-art" viewBox="0 0 240 126" aria-hidden="true">
    <defs><linearGradient id="${gradientId}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="240" height="126" rx="14" fill="url(#${gradientId})"/>
    <circle cx="196" cy="24" r="34" fill="${c}" opacity=".2"/><circle cx="40" cy="112" r="52" fill="#fff" opacity=".1"/>
    <path d="M0 103 C52 72 89 108 133 82 S205 69 240 45 V126 H0Z" fill="${c}" opacity=".22"/>
    <text x="120" y="79" text-anchor="middle" font-size="52" font-family="Arial, sans-serif" font-weight="800" fill="#fff" opacity=".94">${labels[game.motif]}</text>
  </svg>`;
}

function gameCard(game) {
  return `<a class="game-card" href="${game.route}" data-game-id="${game.id}" aria-label="Play ${escapeHtml(game.title)}">
    <div class="thumbnail">${artMarkup(game)}</div>
    <h3>${escapeHtml(game.title)}</h3>
  </a>`;
}

function sectionMarkup({ id, title, subtitle, items }) {
  if (!items.length) return "";
  return `<section id="${id}" class="game-section" aria-labelledby="${id}-title">
    <div class="section-heading"><h2 id="${id}-title">${title}</h2><p>${subtitle}</p></div>
    <div class="game-grid">${items.map(gameCard).join("")}</div>
  </section>`;
}

function renderSections() {
  const query = new URLSearchParams(location.search).get("q") || "";
  const field = header.querySelector("[name=q]");
  if (field) field.value = query;
  document.querySelector("#featured").hidden = Boolean(query.trim());
  const recentGameIds = readRecentlyPlayed(localStorage);
  const recent = recentGameIds.map((id) => games.find((game) => game.id === id)).filter(Boolean).slice(0, 5);
  const newest = [...games].sort((left, right) => right.releaseDate.localeCompare(left.releaseDate));
  const results = searchGames(games, query);
  document.querySelector("#game-sections").innerHTML = query.trim() ? `<section id="search-results" class="game-section" aria-labelledby="search-title"><div class="section-heading"><h2 id="search-title">Search Results</h2><p role="status">“${escapeHtml(query)}” 검색 결과 ${results.length}개</p></div>${results.length ? `<div class="game-grid">${results.map(gameCard).join("")}</div>` : '<div class="search-empty"><h3>일치하는 게임이 없습니다.</h3><p>다른 게임 이름을 입력하거나 전체 목록을 확인하세요.</p><button type="button" class="primary-button" data-clear-search>전체 게임 보기</button></div>'}</section>` : [
    sectionMarkup({ id: "recent", title: "Recently Played", subtitle: "최근 플레이한 게임", items: recent }),
    sectionMarkup({ id: "popular", title: "Popular Games", subtitle: "지금 인기 있는 게임", items: games.filter((game) => game.popular) }),
    sectionMarkup({ id: "multiplayer", title: "Multiplayer", subtitle: "온라인으로 함께 플레이", items: games.filter((game) => game.multiplayer).slice(0, 5) }),
    sectionMarkup({ id: "new-games", title: "New Games", subtitle: "새로 추가된 게임", items: newest.filter((game) => game.id !== "blocks") }),
  ].join("");
  document.querySelectorAll("[data-game-id]").forEach((card) => {
    const game = games.find((item) => item.id === card.dataset.gameId);
    card.addEventListener("click", (event) => {
      if (!shouldHandleNavigation(event)) return;
      event.preventDefault(); recordRecentlyPlayed(localStorage, game.id); navigate(game.route);
    });
  });
  document.querySelector("[data-clear-search]")?.addEventListener("click", () => { navigate("/#popular"); header.querySelector("[name=q]").focus(); });
}

function closeModal(id) { document.querySelector(`#${id}`)?.remove(); }

function showNoticeIfNeeded() {
  if (currentPath() !== "/library" || !shouldShowNotice(localStorage, NOTICE_ID) || document.querySelector("#site-notice")) return;
  document.body.insertAdjacentHTML("beforeend", noticeMarkup());
  const close = () => { acknowledgeNotice(localStorage, NOTICE_ID); closeModal("site-notice"); document.removeEventListener("keydown", onEscape); };
  document.querySelector("#notice-confirm").addEventListener("click", close);
  const onEscape = (event) => { if (event.key === "Escape") close(); };
  document.addEventListener("keydown", onEscape);
}

function renderHeader() {
  header.innerHTML = headerMarkup();
  header.querySelectorAll("[data-route]").forEach((link) => link.addEventListener("click", (event) => {
    if (!shouldHandleNavigation(event)) return;
    event.preventDefault(); navigate(link.getAttribute("href"));
  }));
  const form = header.querySelector("[data-search-form]");
  const field = form.elements.q;
  form.addEventListener("submit", (event) => { event.preventDefault(); navigate(field.value.trim() ? `/?q=${encodeURIComponent(field.value.trim())}#search-results` : "/#popular"); });
  field.addEventListener("input", () => {
    if (currentPath() !== "/library") return;
    const url = new URL(location.href);
    if (field.value.trim()) url.searchParams.set("q", field.value);
    else url.searchParams.delete("q");
    url.hash = "";
    history.replaceState({}, "", `${url.pathname}${url.search}`);
    renderSections();
  });
}

async function renderRoute() {
  const thisRoute = ++routeVersion;
  if (mountedGame?.prepareExit && currentPath() !== mountedGame.path) {
    const leaving = mountedGame;
    try {
      await leaving.prepareExit();
    } catch {
      if (thisRoute === routeVersion) history.pushState({}, "", leaving.path);
      return;
    }
    if (thisRoute !== routeVersion) return;
  }
  if (hasRendered && document.documentElement.dataset.consoleMotion !== "reduced") {
    await pageContent.animate([{opacity:1,transform:"scale(1)"},{opacity:0,transform:"scale(.985)"}], {duration:170,easing:"cubic-bezier(.4,0,1,1)"}).finished.catch(() => {});
    if (thisRoute !== routeVersion) return;
  }
  hasRendered = true;
  const game = getGameByRoute(currentPath());
  const remoteGame = getRemoteGame(currentPath());
  const blocks = game?.id === "blocks";
  const chess = game?.id === "chess";
  const notice = currentPath() === SUGGESTIONS_ROUTE;
  const rankings = currentPath() === "/rankings";
  const settings = currentPath() === "/settings";
  const shop = currentPath() === "/shop";
  const consoleHome = currentPath() === "/";
  const library = currentPath() === "/library";
  const flashCollection = currentPath() === "/collection/flash";
  const returnTo = history.state?.collection || (game && game.id !== "blocks") ? "/collection/flash" : "/";
  if (mountedGame) { mountedGame(); mountedGame = null; }
  const consoleRoute = consoleHome || settings || shop || flashCollection || Boolean(remoteGame);
  document.body.classList.toggle("console-mode", consoleRoute);
  home.classList.toggle("console-shell", notice || consoleRoute);
  home.classList.toggle("game-route", Boolean(game));
  homePage.hidden = !(consoleRoute || library);
  pageContent.querySelector("#notice-root")?.remove();
  pageContent.querySelector(".rankings-page")?.remove();
  pageContent.querySelector("#blocks-root")?.remove();
  pageContent.querySelector("#chess-root")?.remove();
  pageContent.querySelector("#game-root")?.remove();
  pageContent.querySelector(".legacy-game-nav")?.remove();
  pageContent.querySelector(".route-status")?.remove();
  document.title = remoteGame ? `${remoteGame.title} · ZAPLY` : flashCollection ? "Flash Games · ZAPLY" : shop ? "자플 상점 · ZAPLY" : settings ? "설정 · ZAPLY" : notice ? "건의함 · ZAPLY" : rankings ? "Rankings · ZAPLY" : game ? `${game.title} · ZAPLY` : "ZAPLY";
  if (game) pageContent.insertAdjacentHTML("beforeend", '<div class="route-status" role="status">게임을 준비하고 있습니다…</div>');
  try {
  if (notice) {
    pageContent.insertAdjacentHTML('beforeend', '<div id="notice-root"></div>');
    mountedGame = mountNoticePage(document.querySelector('#notice-root'), { navigate, getToken: async () => accessToken || (accessToken = await requestAnonymousAccessToken()) });
  } else if (blocks) {
    pageContent.insertAdjacentHTML("beforeend", '<div id="blocks-root"></div>');
    const module = await import(assetUrl("/blocks.js"));
    if (thisRoute !== routeVersion || location.pathname !== "/game/blocks") return;
    mountedGame = module.mountBlocksPage(document.querySelector("#blocks-root"), {
      getAccessToken: () => accessToken,
    });
    const back = pageContent.querySelector('[data-action="home"]');
    back.textContent = returnTo === "/collection/flash" ? "← Flash Games" : "← ZAPLY";
    back.addEventListener("click", event => { event.stopImmediatePropagation(); void navigate(returnTo); });
  } else if (chess) {
    pageContent.insertAdjacentHTML("beforeend", '<div id="chess-root"></div>');
    const module = await import(assetUrl("/chess.js"));
    if (thisRoute !== routeVersion || location.pathname !== "/game/chess") return;
    mountedGame = module.mountChessPage(document.querySelector("#chess-root"), {
      getAccessToken: () => accessToken,
      navigate,
    });
    const chessNav = document.createElement("nav"); chessNav.className = "legacy-game-nav"; chessNav.setAttribute("aria-label", "게임 화면 이동");
    chessNav.innerHTML = '<button type="button" data-collection-back>← Flash Games</button><button type="button" data-legacy-home>⌂ 홈</button>';
    pageContent.querySelector("#chess-root").before(chessNav);
    chessNav.querySelector("[data-collection-back]").addEventListener("click",()=>navigate("/collection/flash"));
    chessNav.querySelector("[data-legacy-home]").addEventListener("click",()=>navigate("/"));
  } else if (game) {
    pageContent.insertAdjacentHTML("beforeend", '<div id="game-root"></div>');
    const module = await import(assetUrl("/game-page.js"));
    if (thisRoute !== routeVersion || getGameByRoute(location.pathname)?.id !== game.id) return;
    mountedGame = module.mountGamePage(document.querySelector("#game-root"), { game, getAccessToken: () => accessToken, navigate, returnTo });
  } else if (rankings) {
    pageContent.insertAdjacentHTML("beforeend", rankingsMarkup());
    document.querySelectorAll("[data-ranking]").forEach((button) => button.addEventListener("click", () => navigate(`/rankings?game=${button.dataset.game}&ranking=${button.dataset.ranking}`)));
    const definition = resolveRanking(location.search);
    if (definition) {
      const target = document.querySelector("#ranking-detail"); target.innerHTML = '<p class="ranking-loading">Loading leaderboard…</p>';
      try { const data = definition.gameId === "blocks" ? await loadLeaderboard(definition.modeId, 100) : definition.gameId === "chess" ? await loadChessLeaderboard(100) : await loadGameLeaderboard(definition.gameId, definition.modeId, 100); if (thisRoute === routeVersion) target.innerHTML = leaderboardMarkup(definition, data); }
      catch {
        if (thisRoute === routeVersion) {
          target.innerHTML = '<p class="ranking-loading" role="alert">랭킹을 불러오지 못했습니다. 잠시 후 다시 시도하세요.</p><button type="button" class="primary-button" data-retry-ranking>다시 시도</button>';
          target.querySelector("[data-retry-ranking]").addEventListener("click", renderRoute);
        }
      }
    }
  }
  else if (consoleHome) { mountedGame = mountConsoleHome(homePage, { navigate, openDaily }); }
  else if (shop) { mountedGame = mountConsoleShop(homePage, { navigate, storage: guestStorage, openDaily }); }
  else if (settings) { mountedGame = mountConsoleSettings(homePage, { navigate }); }
  else if (flashCollection) { mountedGame = mountFlashCollection(homePage, { navigate }); }
  else if (remoteGame) {
    mountedGame = mountRemoteGame(homePage, { game: remoteGame, navigate });
    recordRecentlyPlayed(localStorage, remoteGame.id);
  }
  else if (library) {
    homePage.innerHTML = document.querySelector("#preserved-catalog").innerHTML;
    renderSections();
    homePage.querySelector("#play-featured").addEventListener("click", () => { recordRecentlyPlayed(localStorage, "blocks"); navigate("/game/blocks"); });
    const noticeLink = homePage.querySelector("[data-notice-link]");
    noticeLink.querySelector("span").textContent = SUGGESTIONS_TITLE;
    noticeLink.addEventListener("click", event => { if (shouldHandleNavigation(event)) { event.preventDefault(); navigate(SUGGESTIONS_ROUTE); } });
  }
  else { homePage.hidden = true; pageContent.insertAdjacentHTML("beforeend", '<section class="route-status"><h1>페이지를 찾을 수 없습니다.</h1><a href="/" data-go-home>게임 목록으로 돌아가기</a></section>'); }
  if (thisRoute !== routeVersion) return;
  if (game) pageContent.querySelector(".route-status")?.remove();
  if (game) {
    recordRecentlyPlayed(localStorage, game.id);
    if (document.documentElement.dataset.consoleMotion !== "reduced") void pageContent.animate([{opacity:0,transform:"scale(1.025)"},{opacity:1,transform:"scale(1)"}],{duration:300,easing:"cubic-bezier(.2,.8,.2,1)"}).finished.catch(() => {});
  }
  } catch {
    if (thisRoute !== routeVersion) return;
    pageContent.querySelector("#blocks-root")?.remove();
    pageContent.querySelector("#chess-root")?.remove();
    pageContent.querySelector("#game-root")?.remove();
    pageContent.querySelector(".route-status")?.remove();
    pageContent.insertAdjacentHTML("beforeend", '<section class="route-status" role="alert"><h1>게임을 불러오지 못했습니다.</h1><p>인터넷 연결을 확인하고 다시 시도하세요.</p><button type="button" class="primary-button" data-retry-route>다시 시도</button><a href="/" data-go-home>게임 목록으로 돌아가기</a></section>');
    pageContent.querySelector("[data-retry-route]").addEventListener("click", () => window.location.reload());
  }
  pageContent.querySelector("[data-go-home]")?.addEventListener("click", (event) => { if (shouldHandleNavigation(event)) { event.preventDefault(); navigate("/"); } });
}

function showHome() {
  renderHeader();
  renderRoute();
}

async function requestAnonymousAccessToken() {
  const response = await fetch(ACCESS_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.token !== "string" || result.token.length < 40) throw new Error("anonymous_access_token_failed");
  return result.token;
}

showHome();
let offeredDay;
function offerDaily() {
  const now = new Date();
  const today = attendanceDate(now);
  if (offeredDay === today || needsGuestName(guestStorage) || document.querySelector("dialog[open]")) return;
  offeredDay = today;
  if (readAttendance(guestStorage, now).canSpin) openDaily();
}
if (needsGuestName(guestStorage)) {
  window.addEventListener(PROFILE_UPDATED, offerDaily, { once: true });
  showGuestNameSetup(guestStorage);
} else {
  offerDaily();
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && ["/", "/shop"].includes(currentPath())) offerDaily();
});
void requestAnonymousAccessToken().then((token) => { accessToken = token; }).then(async () => {
  if (guestStorage?.getItem(WAGER_GUEST_KEY)) await syncBlocksWallet(accessToken, guestStorage);
}).catch(() => {});

window.addEventListener("popstate", renderRoute);
