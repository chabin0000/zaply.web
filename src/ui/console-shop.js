import { readWallet, SCORE_PER_MONEY, settleMarathonMoney, WALLET_KEY, WALLET_UPDATED, WAGER_DELTA_KEY } from "../services/game-money.js";

export const shopIcon = `<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M10 18h28l3 22H7l3-22Z" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M17 21v-7a7 7 0 1 1 14 0v7" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;

export function moneyMarkup() {
  return '<span class="nx-money"><span class="nx-money-mark" aria-hidden="true">M</span><span><strong data-money-balance>0</strong> 머니</span></span>';
}

export function bindMoneyBalance(root, storage, signal) {
  const field = root.querySelector("[data-money-balance]");
  const refresh = () => { field.textContent = readWallet(storage).balance.toLocaleString("ko-KR"); };
  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === WALLET_KEY || event.key === WAGER_DELTA_KEY) refresh();
  }, { signal });
  window.addEventListener(WALLET_UPDATED, refresh, { signal });
  refresh();
  void settleMarathonMoney(storage).then(() => { if (!signal.aborted) refresh(); });
  return refresh;
}

export function mountConsoleShop(root, { navigate, storage, openDaily }) {
  const abort = new AbortController();
  const signal = abort.signal;
  root.innerHTML = `<section class="nx-shop-page" aria-labelledby="nx-shop-title">
    <header class="nx-shop-header">
      <button type="button" class="nx-shop-back" aria-label="홈으로 돌아가기" data-shop-home>←</button>
      <h1 id="nx-shop-title">자플 상점</h1>
      ${moneyMarkup()}
    </header>
    <div class="nx-shop-content">
      <section class="nx-shop-empty">
        <div class="nx-shop-illustration" aria-hidden="true">${shopIcon}</div>
        <h2>아직 판매 중인 상품이 없어요</h2>
      </section>
      <aside class="nx-shop-rewards">
        <div><h2>게임머니 모으기</h2><p>테트리스 마라톤 개인 최고 기록 ${SCORE_PER_MONEY.toLocaleString("ko-KR")}점당 1머니</p></div>
        <div class="nx-shop-reward-actions">
          <button type="button" data-shop-daily>출석 룰렛</button>
          <button type="button" data-shop-play>테트리스 열기 <span aria-hidden="true">→</span></button>
        </div>
      </aside>
    </div>
  </section>`;
  bindMoneyBalance(root, storage, signal);
  const back = root.querySelector("[data-shop-home]");
  back.addEventListener("click", () => navigate("/"), { signal });
  root.querySelector("[data-shop-play]").addEventListener("click", () => navigate("/game/blocks"), { signal });
  root.querySelector("[data-shop-daily]").addEventListener("click", openDaily, { signal });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") navigate("/");
  }, { signal });
  back.focus({ preventScroll: true });
  return () => abort.abort();
}
