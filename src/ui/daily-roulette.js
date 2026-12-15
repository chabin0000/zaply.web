import { ATTENDANCE_BONUS, ATTENDANCE_TARGET, DAILY_PRIZES } from "../domain/daily-roulette.js";
import { claimDailyMoney, readAttendance, WALLET_KEY, WALLET_UPDATED } from "../services/game-money.js";

const step = 360 / DAILY_PRIZES.length;
const wedges = DAILY_PRIZES.map((prize, index) => `${prize.color} ${index * step}deg ${(index + 1) * step}deg`);
const wheelFill = `conic-gradient(from ${-step / 2}deg, ${wedges.join(", ")})`;
const labels = DAILY_PRIZES.map(({ money }, index) => `<span class="nx-roulette-prize" style="--angle:${index * step}deg"><i>M</i>${money.toLocaleString("ko-KR")}</span>`).join("");
const rimLights = Array.from({ length: 20 }, (_, index) => `<i style="--angle:${index * 18}deg"></i>`).join("");

function stopAngle(prize) {
  const index = DAILY_PRIZES.findIndex(({ money }) => money === prize);
  return index < 0 ? 0 : (360 - index * step) % 360;
}

export function showDailyRoulette(storage) {
  if (document.querySelector("dialog[open]")) return;
  const dialog = document.createElement("dialog");
  const listeners = new AbortController();
  dialog.className = "nx-roulette";
  dialog.setAttribute("aria-labelledby", "nx-roulette-title");
  dialog.style.setProperty("--wedge-half", `${step / 2}deg`);
  dialog.innerHTML = `
    <header class="nx-roulette-header">
      <h1 id="nx-roulette-title">오늘의 출석 룰렛</h1>
      <section class="nx-roulette-attendance" aria-label="출석 보너스" data-roulette-intro>
        <strong class="nx-roulette-bonus">+${ATTENDANCE_BONUS}<small>머니</small></strong>
        <p>누적 출석 ${ATTENDANCE_TARGET}일 보너스</p>
        <div class="nx-roulette-meter">
          <ol aria-hidden="true">${Array.from({ length: ATTENDANCE_TARGET }, () => "<li></li>").join("")}</ol>
          <span><span class="sr-only">출석 </span><b data-attendance-progress></b>일</span>
        </div>
      </section>
    </header>
    <div class="nx-roulette-wheel-frame">
      <div class="nx-roulette-rim" aria-hidden="true">${rimLights}</div>
      <span class="nx-roulette-pointer" aria-hidden="true"></span>
      <div class="nx-roulette-wheel" aria-hidden="true" style="background:${wheelFill}">${labels}</div>
      <button type="button" class="nx-roulette-spin" data-spin>룰렛 돌리기</button>
    </div>
    <p class="nx-roulette-message" role="status"></p>
    <section class="nx-roulette-reward" aria-labelledby="nx-roulette-reward-title" data-roulette-reward hidden>
      <span class="nx-roulette-medal" aria-hidden="true">✦</span>
      <h2 id="nx-roulette-reward-title">획득한 게임머니</h2>
      <p class="nx-roulette-amount"><strong data-prize></strong><span>머니</span></p>
      <div class="nx-roulette-reward-detail" data-bonus-row hidden><span>7일 출석 보너스</span><strong data-bonus></strong></div>
      <div class="nx-roulette-reward-detail"><span>현재 잔액</span><strong data-balance></strong></div>
      <button type="button" class="nx-roulette-continue" data-roulette-continue>계속하기</button>
    </section>`;
  const wheel = dialog.querySelector(".nx-roulette-wheel");
  const spin = dialog.querySelector("[data-spin]");
  const continueButton = dialog.querySelector("[data-roulette-continue]");
  const title = dialog.querySelector("#nx-roulette-title");
  const intro = dialog.querySelector("[data-roulette-intro]");
  const reward = dialog.querySelector("[data-roulette-reward]");
  const prize = dialog.querySelector("[data-prize]");
  const bonusRow = dialog.querySelector("[data-bonus-row]");
  const bonus = dialog.querySelector("[data-bonus]");
  const balance = dialog.querySelector("[data-balance]");
  const message = dialog.querySelector(".nx-roulette-message");
  const progress = dialog.querySelector("[data-attendance-progress]");
  const days = [...dialog.querySelectorAll(".nx-roulette-attendance li")];
  let busy = false;

  function refresh() {
    const state = readAttendance(storage);
    const won = !state.canSpin;
    const currentDay = state.canSpin ? state.days % ATTENDANCE_TARGET : ((state.days - 1) % ATTENDANCE_TARGET) + 1;
    progress.textContent = `${currentDay}/${ATTENDANCE_TARGET}`;
    days.forEach((item, index) => item.classList.toggle("is-stamped", index < currentDay));
    dialog.dataset.state = won ? "result" : "ready";
    title.textContent = won ? "게임머니에 당첨됐어요!" : "오늘의 출석 룰렛";
    intro.hidden = won;
    reward.hidden = !won;
    spin.hidden = won;
    spin.disabled = won;
    spin.textContent = "룰렛 돌리기";
    const angle = won ? stopAngle(state.prize) : 0;
    wheel.style.transform = `rotate(${angle}deg)`;
    wheel.style.setProperty("--settled-angle", `${angle}deg`);
    message.textContent = "";
    if (!won) return;
    prize.textContent = `+${state.prize.toLocaleString("ko-KR")}`;
    bonusRow.hidden = !state.bonus;
    bonus.textContent = `+${state.bonus.toLocaleString("ko-KR")}머니`;
    balance.textContent = `${state.balance.toLocaleString("ko-KR")}머니`;
  }

  spin.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    spin.disabled = true;
    spin.textContent = "회전 중…";
    message.textContent = "";
    const result = await claimDailyMoney(storage);
    if (result.claimed) {
      const finalAngle = 360 * 5 + stopAngle(result.prize);
      const reduced = document.documentElement.dataset.consoleMotion === "reduced"
        || matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reduced) {
        await wheel.animate([{ transform: "rotate(0deg)" }, { transform: `rotate(${finalAngle}deg)` }], {
          duration: 3000, easing: "cubic-bezier(.12,.7,.1,1)",
        }).finished.catch(() => {});
      }
      window.dispatchEvent(new Event(WALLET_UPDATED));
    }
    busy = false;
    refresh();
    if (result.storageError) {
      message.textContent = "게임머니를 저장하지 못했어요. 다시 시도해 주세요.";
    } else if (spin.hidden) {
      continueButton.focus({ preventScroll: true });
    }
  });
  continueButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  dialog.addEventListener("close", () => { listeners.abort(); dialog.remove(); }, { once: true });
  window.addEventListener("storage", (event) => {
    if (!busy && (!event.key || event.key === WALLET_KEY)) refresh();
  }, { signal: listeners.signal });
  refresh();
  document.body.append(dialog);
  dialog.showModal();
}
