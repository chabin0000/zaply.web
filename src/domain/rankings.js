export const RANKING_DEFINITIONS = Object.freeze([
  { id: "40-lines", gameId: "blocks", gameTitle: "TETRIS", title: "40 Lines", metric: "timeMs", sortDirection: "ascending", modeId: "sprint40" },
  { id: "marathon", gameId: "blocks", gameTitle: "TETRIS", title: "Marathon", metric: "score", sortDirection: "descending", modeId: "marathon" },
  { id: "chess-rating", gameId: "chess", gameTitle: "CHESS", title: "Rating", metric: "rating", sortDirection: "descending", modeId: "rating" },
  { id: "grid-blast-classic", gameId: "grid-blast", gameTitle: "GRID BLAST", title: "Classic", metric: "score", sortDirection: "descending", modeId: "classic" },
  { id: "2048-classic", gameId: "2048", gameTitle: "2048", title: "Classic", metric: "score", sortDirection: "descending", modeId: "classic" },
  { id: "snake-classic", gameId: "snake", gameTitle: "SNAKE", title: "Classic", metric: "score", sortDirection: "descending", modeId: "classic" },
  { id: "minesweeper-classic", gameId: "minesweeper", gameTitle: "MINESWEEPER", title: "Classic 10×10 · 20 Mines", metric: "timeMs", sortDirection: "ascending", modeId: "classic" },
  { id: "breakout-classic", gameId: "breakout", gameTitle: "BREAKOUT", title: "Classic", metric: "score", sortDirection: "descending", modeId: "classic" },
  { id: "solitaire-classic", gameId: "solitaire", gameTitle: "SOLITAIRE", title: "Classic", metric: "completionTimeMs", sortDirection: "ascending", modeId: "classic" },
]);

export function rankingState(definitions = RANKING_DEFINITIONS) { return { definitions }; }

export function resolveRanking(search) {
  const params = new URLSearchParams(search);
  const id = params.get("ranking");
  return id ? RANKING_DEFINITIONS.find((item) => item.id === id) : RANKING_DEFINITIONS.find((item) => item.gameId === params.get("game"));
}

export function rankingsMarkup(_profile, definitions = RANKING_DEFINITIONS) {
  const cards = definitions.map((item) => `<button class="ranking-card ranking-link" data-game="${item.gameId}" data-ranking="${item.id}" type="button"><span>${item.gameTitle}</span><h2>${item.title}</h2><p>${item.sortDirection === "ascending" ? "Fastest verified completion" : "Highest verified score"}</p><p class="secondary">${item.sortDirection === "ascending" ? "낮은 기록이 상위 순위입니다." : "높은 점수가 상위 순위입니다."}</p></button>`).join("");
  return `<section class="rankings-page"><p class="eyebrow blue">RANKINGS HUB</p><h1>Rankings</h1><p class="page-lead">게임별 TOP 100 기록을 확인하세요.</p><div class="ranking-grid">${cards}</div><div id="ranking-detail"></div></section>`;
}

function escapeText(value) { return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]); }
function formatTime(ms) { const value = Number(ms) || 0; return `${Math.floor(value / 60000)}:${String(Math.floor((value % 60000) / 1000)).padStart(2, "0")}.${String(value % 1000).padStart(3, "0")}`; }

export function leaderboardMarkup(definition, leaderboard = { top: [] }) {
  if (definition.gameId === "chess") {
    const rows = (leaderboard.top || []).map((row) => `<li class="chess-ranking-row"><b>#${row.rank}</b><span>${escapeText(row.displayName)}</span><strong>${Number(row.rating).toLocaleString()}</strong><small>W ${row.wins} · D ${row.draws} · L ${row.losses}</small></li>`).join("") || "<li class=empty>3경기를 완료한 플레이어가 아직 없습니다.</li>";
    return `<section class="ranking-detail-card"><span>CHESS</span><h2>Rating</h2><ol>${rows}</ol></section>`;
  }
  const format = (row) => definition.gameId === "blocks" ? (definition.metric === "timeMs" ? formatTime(row.timeMs) : Number(row.score).toLocaleString()) : (definition.sortDirection === "ascending" ? formatTime(row.primaryValue) : Number(row.primaryValue).toLocaleString());
  const rows = (leaderboard.top || []).map((row) => `<li><b>#${row.rank}</b><span>${escapeText(row.displayName)}</span><strong>${format(row)}</strong></li>`).join("") || "<li class=empty>아직 등록된 기록이 없습니다.</li>";
  return `<section class="ranking-detail-card"><span>${definition.gameTitle}</span><h2>${definition.title}</h2><ol>${rows}</ol></section>`;
}
