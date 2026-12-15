export function headerMarkup() {
  return `<a class="brand" href="/" data-route>ZAPLY</a><nav aria-label="Primary navigation"><a href="/#popular" data-route>Games</a><a href="/#multiplayer" data-route>Multiplayer</a><a href="/rankings" data-route>Rankings</a></nav><form class="header-actions" role="search" action="/" data-search-form><label class="sr-only" for="game-search">게임 검색 / Search games</label><input id="game-search" type="search" name="q" placeholder="Search games…" maxlength="100" autocomplete="off"><button class="search-button" type="submit" aria-label="검색">⌕</button></form>`;
}
