const SEARCH_ALIASES = { blocks: "테트리스 tetris blocks", chess: "체스", minesweeper: "지뢰찾기", snake: "스네이크 뱀", solitaire: "솔리테어 카드", breakout: "벽돌깨기", minecraft: "마인크래프트 마크 eaglercraft" };
const normalize = (value) => String(value).normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function searchGames(games, query = "") {
  const terms = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  return games.filter((game) => {
    const text = normalize(`${game.title} ${game.id} ${SEARCH_ALIASES[game.id] || ""}`);
    return terms.every((term) => text.includes(term));
  });
}

export function shouldHandleNavigation(event) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function routePathname(pathname, embeddedShell = false) {
  return embeddedShell && pathname === "/userCodeAppPanel" ? "/" : pathname;
}
