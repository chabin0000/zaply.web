import { BlocksEngine } from "./core/engine.js";
import { addGarbage } from "./core/board.js";
import { ARR_MS, DAS_MS, GAME_VERSION, LOCK_DELAY_MS } from "./core/constants.js";
import { marathonDropDelay } from "./modes/marathon.js";
import { ActiveTimer, Sprint40Mode, calculatePps, formatDuration } from "./modes/timing.js";
import { InputController } from "./input/input-controller.js";
import { BlocksAudio, Effects } from "./render/effects.js";
import { BlocksRenderer } from "./render/renderer.js";
import { createAnonymousSession, createRunTicket, loadLeaderboard, submitRun } from "./services/api.js";
import { recordRecentlyPlayed } from "./services/recent.js";
import { PROFILE_KEY, PROFILE_UPDATED, readGuestName } from "../ui/console-state.js";
import { bindMoneyBalance, moneyMarkup } from "../ui/console-shop.js";
import { readWallet, rememberWagerDelta, settleMarathonMoney } from "../services/game-money.js";
import { updateLocalBest } from "./services/local-best.js";
import { canSubmitSoloResult, resultRowsMarkup } from "./services/result-view.js";
import { calculateAttack } from "./multiplayer/attack.js";
import { createGarbageHoles } from "./multiplayer/garbage.js";
import { BlocksMultiplayerClient, matchStartDelayMs } from "./multiplayer/client.js";
import { assetUrl } from "../services/assets.js";

const DEFAULTS = Object.freeze({ das: DAS_MS, arr: ARR_MS, softDrop: 35, effects: true, shake: true, warningSound: true, sound: true });
const SETTINGS_KEY = "zaply.blocks.settings.v1";

function loadSettings() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") }; } catch { return { ...DEFAULTS }; } }
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]); }
function resultMetric(mode, result) { return mode === "sprint40" ? formatDuration(result.finalTimeMs) : Number(result.score).toLocaleString(); }

function ensureStyles() {
  if (document.querySelector('link[data-blocks-style]')) return;
  const link = document.createElement("link"); link.rel = "stylesheet"; link.href = assetUrl("/blocks.css"); link.dataset.blocksStyle = "true"; document.head.append(link);
}

function shellMarkup() {
  return `<section class="blocks-page" aria-label="TETRIS">
    <div class="blocks-bg" aria-hidden="true"></div>
    <header class="blocks-topbar"><button data-action="home">← ZAPLY</button><div class="blocks-guest-status"><span data-player>GUEST</span>${moneyMarkup()}</div></header>
    <main class="blocks-stage">
      <section class="blocks-menu" data-screen="menu">
        <div class="blocks-title">
          <div class="title-emblem" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <h1>TETRIS</h1>
        </div>
        <div class="blocks-mode-band">
          <nav class="blocks-mode-list" aria-label="게임 모드">
            <button data-mode="sprint40"><span>40 LINES</span><small>40줄 기록 도전</small></button>
            <button data-mode="marathon"><span>MARATHON</span><small>최고 점수 도전</small></button>
            <button data-action="online"><span>VS 1V1</span><small>온라인 대전</small></button>
            <button data-action="room"><span>PRIVATE ROOM</span><small>친구와 대전</small></button>
          </nav>
        </div>
        <div class="menu-footer"><button data-action="leaderboards">랭킹</button><button data-action="settings">설정</button></div>
      </section>
      <section class="blocks-game" data-screen="game" hidden>
        <aside class="blocks-side left">
          <div class="mini-panel"><span>HOLD</span><canvas data-hold width="112" height="92"></canvas></div>
          <div class="stat-list">
            <div><span>TIME</span><strong data-time>0:00.000</strong></div>
            <div><span>LINES</span><strong data-lines>0</strong></div>
            <div><span>PIECES / PPS</span><strong><b data-pieces>0</b> · <b data-pps>0.00</b></strong></div>
            <div><span>SCORE</span><strong data-score>0</strong></div>
          </div>
        </aside>
        <div class="board-column">
          <span class="danger-label" data-danger-label hidden>위험</span>
          <div class="board-frame">
            <i class="danger-flame left" aria-hidden="true"></i>
            <i class="danger-flame right" aria-hidden="true"></i>
            <canvas data-board width="300" height="600"></canvas>
            <div class="game-overlay" data-pause hidden><h2>일시정지</h2><p>ESC 또는 P로 계속</p></div>
            <div class="impact" data-impact></div>
          </div>
          <div class="garbage-meter" data-garbage></div>
        </div>
        <aside class="blocks-side right">
          <div class="mini-panel next"><span>NEXT</span><canvas data-next width="112" height="260"></canvas></div>
          <div class="mini-panel enemy-panel" hidden><span data-opponent>OPPONENT</span><canvas data-enemy width="112" height="224"></canvas></div>
        </aside>
        <div class="game-actions">
          <button class="quiet-button" data-action="pause">일시정지</button>
          <button class="quiet-button" data-action="menu">메뉴</button>
        </div>
      </section>
      <section class="blocks-result" data-screen="result" hidden></section>
      <section class="blocks-settings" data-screen="settings" hidden></section>
      <section class="blocks-online" data-screen="online" hidden></section>
    </main>
  </section>`;
}

export function mountBlocksPage(root, context) {
  ensureStyles(); recordRecentlyPlayed(localStorage, "blocks"); document.title = "TETRIS · ZAPLY"; root.innerHTML = shellMarkup();
  const page = root.querySelector(".blocks-page");
  let settings = loadSettings(); let controller = null; let input = null; let frame = 0;
  let pendingResult = null; let runVersion = 0; let onlineTimer; let resultTimer; let runTicket = null; let multiplayerClient = null;
  const screens = Object.fromEntries([...root.querySelectorAll("[data-screen]")].map((element) => [element.dataset.screen, element]));
  const audio = new BlocksAudio();
  const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function show(name) { page.dataset.view = name; Object.entries(screens).forEach(([key, element]) => { element.hidden = key !== name; }); }
  const profileEvents = new AbortController();
  const refreshMoney = bindMoneyBalance(root, localStorage, profileEvents.signal);
  const guestName = () => readGuestName(localStorage);
  function updatePlayer() { root.querySelector("[data-player]").textContent = guestName() || "GUEST"; }
  window.addEventListener(PROFILE_UPDATED, updatePlayer, { signal: profileEvents.signal });
  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === PROFILE_KEY) updatePlayer();
  }, { signal: profileEvents.signal });
  function go(path) { history.pushState({}, "", path); window.dispatchEvent(new PopStateEvent("popstate")); }
  updatePlayer();

  async function startGame(mode, onlineMatch = null) {
    controller?.stop();
    clearTimeout(resultTimer);
    const version = ++runVersion;
    pendingResult = null;
    show("game");
    screens.game.dataset.effects = settings.effects ? "on" : "off";
    const board = root.querySelector("[data-board]");
    const boardFrame = board.parentElement;
    const dangerLabel = root.querySelector("[data-danger-label]");
    const pauseOverlay = root.querySelector("[data-pause]");
    board.style.transform = "";
    pauseOverlay.hidden = true;
    dangerLabel.hidden = true;
    delete boardFrame.dataset.danger;
    root.querySelector("[data-garbage]").style.height = "0";
    root.querySelector("[data-impact]").classList.remove("show");
    const accessToken = context.getAccessToken();
    let ticket;
    if (onlineMatch) ticket = { runId: onlineMatch.matchId, seed: onlineMatch.seed, gameVersion: GAME_VERSION, rankable: false };
    else try { ticket = await createRunTicket(accessToken, mode); }
    catch { ticket = { runId: crypto.randomUUID(), seed: crypto.randomUUID(), gameVersion: GAME_VERSION, rankable: false }; }
    if (version !== runVersion) return;
    runTicket = ticket;
    const engine = new BlocksEngine({ seed: runTicket.seed, clock: () => performance.now() }); const effects = new Effects();
    const renderer = new BlocksRenderer(board, root.querySelector("[data-hold]"), root.querySelector("[data-next]"), effects, { motion: settings.effects && motion, shake: settings.shake && motion });
    const timer = new ActiveTimer(performance.now()); const sprint = mode === "sprint40" ? new Sprint40Mode({ startedAt: timer.startedAt }) : null;
    let paused = false; let lastGravity = performance.now(); let groundedAt = null; let finished = false; let waitingOnlineResult = false; let incomingGarbage = 0; let lastSnapshot = 0; let backToBack = false; let submittedRecordId = null; let resultSkipped = false; let localBest = null; let reward = null;
    const enemyPanel = root.querySelector(".enemy-panel"); enemyPanel.hidden = !onlineMatch; if (onlineMatch) root.querySelector("[data-opponent]").textContent = onlineMatch.opponent?.displayName || "OPPONENT";
    const drawEnemy = (board = []) => { const canvas = root.querySelector("[data-enemy]"); const ctx = canvas.getContext("2d"); const cell = canvas.width / 10; ctx.clearRect(0,0,canvas.width,canvas.height); ctx.fillStyle="#030814";ctx.fillRect(0,0,canvas.width,canvas.height); board.forEach((row,r)=>row.forEach((value,c)=>{if(value){ctx.fillStyle="#6885bd";ctx.fillRect(c*cell+1,r*cell+1,cell-2,cell-2);}})); };
    const onGarbage = (event) => { incomingGarbage = event.detail.incoming || 0; root.querySelector("[data-garbage]").style.height = `${Math.min(20, incomingGarbage) * 5}%`; };
    const onSnapshot = (event) => drawEnemy(event.detail.board);
    if (onlineMatch) drawEnemy();
    function clearMatchListeners() {
      if (!onlineMatch) return;
      multiplayerClient.removeEventListener("GARBAGE", onGarbage);
      multiplayerClient.removeEventListener("BOARD_SNAPSHOT", onSnapshot);
      multiplayerClient.removeEventListener("RESULT", onOnlineResult);
    }
    const onOnlineResult = (event) => { if (finished) return; finished = true; clearMatchListeners(); audio.updateWarning(null, 0); input.destroy(); cancelAnimationFrame(frame); show("result"); const payload = event.detail; screens.result.innerHTML = `<p class="blocks-kicker">CASUAL 1V1</p><h2 class="online-outcome">${payload.outcome}</h2><p>Opponent: <strong>${escapeHtml(payload.opponent?.displayName || onlineMatch.opponent?.displayName || "PLAYER")}</strong></p><div class="result-stats"><span>LINES <b>${engine.lines}</b></span><span>ATTACK <b data-attack-total>—</b></span><span>PPS <b>${calculatePps({placedPieces:engine.placedPieces,elapsedMs:timer.elapsed(performance.now())}).toFixed(2)}</b></span></div><div class=result-actions>${onlineMatch.stake ? `<p>1인당 판돈 ${onlineMatch.stake.toLocaleString("ko-KR")}머니</p>` : "<button data-action=rematch>REMATCH</button>"}<button data-action=menu>MENU</button></div>`; screens.result.querySelector("[data-action=rematch]")?.addEventListener("click",()=>{show("online");multiplayerClient.rematch();}); screens.result.querySelector("[data-action=menu]").addEventListener("click",()=>show("menu")); };
    if (onlineMatch) { multiplayerClient.addEventListener("GARBAGE", onGarbage); multiplayerClient.addEventListener("BOARD_SNAPSHOT", onSnapshot); multiplayerClient.addEventListener("RESULT", onOnlineResult, { once:true }); }
    const action = (_name, callback) => () => { if (paused || finished || waitingOnlineResult) return; const previousLockResets = engine.lockResets; const changed = callback(); if (changed && engine.canResetLockDelay(previousLockResets)) groundedAt = performance.now(); processEvents(); };
    function togglePause() { if (finished || waitingOnlineResult) return; paused = !paused; root.querySelector("[data-pause]").hidden = !paused; if (paused) { audio.updateWarning(null, 0); timer.pause(performance.now()); input.setEnabled(false); } else { timer.resume(performance.now()); lastGravity = performance.now(); groundedAt = null; input.setEnabled(true); } }
    input?.destroy(); input = new InputController(document, { left: action("left", () => engine.move(-1)), right: action("right", () => engine.move(1)), softDrop: action("softDrop", () => engine.softDrop()), rotate: action("rotate", () => engine.rotate(1)), hardDrop: action("hardDrop", () => engine.hardDrop()), hold: action("hold", () => engine.hold()), pause: togglePause }, settings); input.setEnabled(true);
    engine.start();
    renderer.draw(engine, performance.now());
    function processEvents() {
      for (const event of engine.drainEvents()) {
        if (event.type === "lineClear") {
          if (settings.effects && motion) effects.lineClear(event.rows, performance.now());
          if (settings.sound) audio.play("clear");
          const impact = root.querySelector("[data-impact]");
          if (settings.effects) {
            impact.textContent = event.count === 4 ? "TETRIS" : event.combo > 0 ? `${event.combo} COMBO` : ["", "SINGLE", "DOUBLE", "TRIPLE"][event.count];
            impact.classList.remove("show");
            void impact.offsetWidth;
            impact.classList.add("show");
          }
          const won = sprint?.recordClear(event.count, performance.now()); if (won) finish("victory", won.finalTimeMs);
          if (onlineMatch) { const isB2B = event.count === 4 && backToBack; const attack = calculateAttack({ lines: event.count, combo: event.combo, backToBack: isB2B }); backToBack = event.count === 4; if (attack) multiplayerClient.attack(attack); }
        }
        if (event.type === "lock" && onlineMatch && incomingGarbage > 0) { const amount = incomingGarbage; addGarbage(engine.board, amount, createGarbageHoles(`${onlineMatch.seed}:${engine.placedPieces}`, amount)); incomingGarbage = 0; root.querySelector("[data-garbage]").style.height = "0"; if (settings.effects && motion) effects.impact(performance.now(), 4); }
        if (event.type === "hardDrop") {
          if (settings.effects && motion) effects.hardDrop(event.piece, event.distance, performance.now());
          if (settings.sound) audio.play("drop");
        }
        if (event.type === "finish" && !finished) { if (onlineMatch) { waitingOnlineResult = true; audio.updateWarning(null, 0); input.destroy(); cancelAnimationFrame(frame); multiplayerClient.ko({ lines: engine.lines, pps: calculatePps({ placedPieces: engine.placedPieces, elapsedMs: timer.elapsed(performance.now()) }) }); } else finish("topout", null); }
      }
    }
    async function finish(reason, finalTimeMs) {
      if (finished) return; finished = true; audio.updateWarning(null, 0); input.destroy(); cancelAnimationFrame(frame);
      const elapsedMs = finalTimeMs ?? timer.elapsed(performance.now());
      pendingResult = { runId: runTicket.runId, gameId: "blocks", mode, finalTimeMs: mode === "sprint40" ? elapsedMs : null, durationMs: elapsedMs, score: engine.score, lines: engine.lines, placedPieces: engine.placedPieces, seed: runTicket.seed, gameVersion: runTicket.gameVersion || GAME_VERSION, finishedAt: Date.now(), reason, pps: calculatePps({ placedPieces: engine.placedPieces, elapsedMs }) };
      if (mode === "marathon") {
        reward = await settleMarathonMoney(localStorage, pendingResult.score);
        if (version !== runVersion) return;
        localBest = { isNew: reward.isNew };
        refreshMoney();
      } else {
        localBest = updateLocalBest(localStorage, mode, pendingResult);
      }
      if (settings.effects && motion && (effects.breaks.length || effects.trails.length)) {
        const replayUntil = performance.now() + (reason === "victory" ? 420 : 230);
        const animateFinish = (now) => {
          renderer.draw(engine, now);
          if (now < replayUntil) frame = requestAnimationFrame(animateFinish);
        };
        frame = requestAnimationFrame(animateFinish);
        resultTimer = setTimeout(() => renderResult(), replayUntil - performance.now());
      } else {
        renderResult();
      }
    }
    async function renderResult(leaderboard = null) {
      if (version !== runVersion) return;
      show("result"); if (!leaderboard) try { leaderboard = await loadLeaderboard(mode, 5); } catch { leaderboard = { top: [] }; }
      if (version !== runVersion) return;
      const rows = resultRowsMarkup(mode, leaderboard.top, submittedRecordId);
      const yourRun = leaderboard.yourRun && !leaderboard.top?.some((row) => row.recordId === leaderboard.yourRun.recordId) ? `<p class="my-rank your-run">#${leaderboard.yourRun.rank} ${escapeHtml(leaderboard.yourRun.displayName)} · YOUR RUN</p>` : "";
      const canSave = canSubmitSoloResult(pendingResult) && runTicket.rankable !== false && !submittedRecordId && !resultSkipped;
      const displayName = guestName();
      const saveForm = canSave && displayName ? `<form class=save-record data-save-record><p><strong>${escapeHtml(displayName)}</strong> 프로필로 랭킹에 등록</p><p class=form-error data-record-error role=status></p><button type=submit>기록 등록</button><button type=button data-action=skip-record>건너뛰기</button></form>` : "";
      const rewardMessage = reward?.storageError
        ? '<p class="blocks-money-reward" role="status">게임머니를 저장하지 못했어요.</p>'
        : reward?.earned > 0 ? `<p class="blocks-money-reward" role="status">+${reward.earned.toLocaleString("ko-KR")}머니 획득</p>` : "";
      screens.result.innerHTML = `<p class="blocks-kicker">${pendingResult.reason === "victory" ? "VICTORY" : pendingResult.mode === "sprint40" ? "DNF" : "GAME OVER"}</p><h2>${mode === "sprint40" ? "TIME" : "SCORE"}<strong>${resultMetric(mode, pendingResult)}</strong></h2><div class="result-stats"><span>LINES <b>${pendingResult.lines}</b></span><span>PIECES <b>${pendingResult.placedPieces}</b></span><span>PPS <b>${pendingResult.pps.toFixed(2)}</b></span></div>${localBest?.isNew ? "<p class=new-record>LOCAL BEST</p>" : ""}${rewardMessage}<div class="result-board"><h3>TOP 5</h3><ol>${rows}</ol>${yourRun}</div>${saveForm}<div class=result-actions><button data-action=again>PLAY AGAIN</button><button data-action=full>VIEW FULL LEADERBOARD</button><button data-action=menu>MENU</button></div>`;
      screens.result.querySelector("[data-save-record]")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const button = form.querySelector('[type="submit"]');
        button.disabled = true;
        try {
          const response = await submitRun(context.getAccessToken(), { ...pendingResult, displayName: guestName() || displayName });
          submittedRecordId = response.recordId;
          await renderResult(response);
        } catch (error) {
          button.disabled = false;
          form.querySelector("[data-record-error]").textContent = error.status === 409 ? "이미 제출된 기록입니다." : "기록을 저장하지 못했습니다.";
        }
      });
      screens.result.querySelector("[data-action=skip-record]")?.addEventListener("click", () => { resultSkipped = true; renderResult(leaderboard); });
      screens.result.querySelector("[data-action=again]")?.addEventListener("click", () => startGame(mode)); screens.result.querySelector("[data-action=menu]")?.addEventListener("click", () => show("menu")); screens.result.querySelector("[data-action=full]")?.addEventListener("click", () => go(`/rankings?game=blocks&ranking=${mode === "sprint40" ? "40-lines" : "marathon"}`));
    }
    let dangerLevel;
    function updateDanger(now) {
      const highest = engine.board.findIndex((row) => row.some(Boolean));
      const center = engine.board.findIndex((row) => row.slice(3, 7).some(Boolean));
      const clearance = Math.min(highest < 0 ? 20 : highest + 1, center < 0 ? 20 : center) - incomingGarbage;
      const level = clearance <= 2 ? "critical" : clearance <= 5 ? "warning" : null;
      if (level !== dangerLevel) {
        dangerLevel = level;
        boardFrame.dataset.danger = level || "";
        dangerLabel.hidden = !level;
        dangerLabel.textContent = level === "critical" ? "탑아웃 임박" : "블록 높이 위험";
      }
      audio.updateWarning(settings.warningSound ? level : null, now);
    }
    const loop = (now) => { if (finished || waitingOnlineResult) return; if (!paused) { const delay = mode === "marathon" ? marathonDropDelay(engine.lines) : 1000; if (now - lastGravity >= delay) { if (!engine.softDrop()) groundedAt ??= now; else groundedAt = null; lastGravity = now; } if (groundedAt !== null && now - groundedAt >= LOCK_DELAY_MS) { engine.lock("gravity"); groundedAt = null; processEvents(); } if (finished || waitingOnlineResult) return; updateDanger(now); renderer.draw(engine, now); const elapsed = timer.elapsed(now); root.querySelector("[data-time]").textContent = formatDuration(elapsed); root.querySelector("[data-lines]").textContent = mode === "sprint40" ? `${engine.lines}/40` : engine.lines; root.querySelector("[data-pieces]").textContent = engine.placedPieces; root.querySelector("[data-pps]").textContent = calculatePps({ placedPieces: engine.placedPieces, elapsedMs: elapsed }).toFixed(2); root.querySelector("[data-score]").textContent = engine.score.toLocaleString(); if (onlineMatch && now-lastSnapshot>=150) { multiplayerClient.snapshot(engine.board,{lines:engine.lines,pps:calculatePps({placedPieces:engine.placedPieces,elapsedMs:elapsed})}); lastSnapshot=now; } } frame = requestAnimationFrame(loop); };
    controller = { stop: () => { finished = true; clearMatchListeners(); audio.updateWarning(null, 0); input?.destroy(); cancelAnimationFrame(frame); } }; frame = requestAnimationFrame(loop);
  }

  function showOnline(action) {
    controller?.stop();
    clearTimeout(onlineTimer);
    multiplayerClient?.close();
    const client = new BlocksMultiplayerClient({ getSession: () => createAnonymousSession(context.getAccessToken()) });
    multiplayerClient = client;
    const privateRoom = action === "room";
    const lobby = screens.online;
    let displayName = guestName();
    let opponent = null;
    let roomCode = "";
    let countdown = false;
    let stake = 0;
    client.addEventListener("WALLET", ({ detail }) => rememberWagerDelta(localStorage, detail));

    show("online");
    function renderLobby(title, content, message, phase = "entry") {
      lobby.dataset.phase = phase;
      lobby.innerHTML = `
        <div class="arena-content">
          <p class="blocks-kicker">${privateRoom ? "PRIVATE ROOM" : "VS 1V1"}</p>
          <h2>${title}</h2>
          ${content}
          <p class="arena-status" data-online-status role="status">${message}</p>
          <button class="arena-back" data-action="menu">← 타이틀로</button>
        </div>`;
    }

    function renderEntry(error = "") {
      renderLobby(privateRoom ? "친구와 대전" : "온라인 대전", `
        <form class="room-actions">
          <p class="arena-guest-name">자플 프로필 <strong>${escapeHtml(guestName())}</strong></p>
          <label>1인당 판돈 (게임머니)<input name="stake" type="number" min="0" step="1" value="0" required></label>
          ${privateRoom ? `
            <button type="button" data-create>방 만들기</button>
            <div class="room-join">
              <label>방 코드<input name="code" maxlength="6" placeholder="ABC123" autocapitalize="characters" spellcheck="false"></label>
              <button type="submit">입장</button>
            </div>` : '<button type="submit">상대 찾기</button>'}
          <p class="form-error" data-name-error role="alert"></p>
        </form>`, error);
      const form = lobby.querySelector("form");
      form.querySelector("[data-create]")?.addEventListener("click", () => connect("create", form));
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        connect(privateRoom ? "join" : "queue", form);
      });
    }

    function matchup() {
      return `<div class="arena-matchup">
        <div><span>나</span><strong>${escapeHtml(displayName)}</strong></div>
        <b aria-hidden="true">VS</b>
        <div><span>상대</span><strong>${escapeHtml(opponent?.displayName || "대기 중")}</strong></div>
      </div>${roomCode ? `<p class="arena-room-code">방 코드 <strong>${escapeHtml(roomCode)}</strong></p>` : ""}`;
    }

    function renderWaiting(title, message) {
      renderLobby(title, `<div class="arena-scanner" aria-hidden="true"></div>${matchup()}`, message, "waiting");
    }

    function renderReady(detail) {
      opponent = detail.opponent || opponent;
      stake = detail.stake ?? stake;
      roomCode = detail.roomCode || roomCode;
      countdown = false;
      if (!opponent) {
        renderWaiting("친구 대기 중", "방 코드를 친구에게 공유하세요.");
        return;
      }
      renderLobby("대전 준비", `${matchup()}${stake ? `<p>1인당 ${stake.toLocaleString("ko-KR")}머니 · 승자에게 ${(2 * stake).toLocaleString("ko-KR")}머니 지급</p>` : ""}<button class="arena-primary" data-ready>${stake ? "판돈에 동의하고 준비" : "준비 완료"}</button>`, "두 플레이어가 준비하면 대전이 시작됩니다.", "ready");
      lobby.querySelector("[data-ready]").addEventListener("click", (event) => {
        if (settings.sound || settings.warningSound) audio.unlock();
        client.ready(stake);
        event.currentTarget.disabled = true;
        lobby.querySelector("[data-online-status]").textContent = "상대가 준비하기를 기다리는 중…";
      });
    }

    const isActive = () => client === multiplayerClient && !lobby.hidden;
    function on(type, callback) {
      client.addEventListener(type, ({ detail }) => { if (isActive()) callback(detail); });
    }

    on("MATCH_FOUND", renderReady);
    on("ROOM_JOINED", renderReady);
    on("ROOM_CREATED", (detail) => {
      roomCode = detail.roomCode;
      renderWaiting("친구 대기 중", "방 코드를 친구에게 공유하세요.");
    });
    on("MATCH_START", (detail) => {
      if (countdown) return;
      countdown = true;
      const delay = matchStartDelayMs(detail);
      const endsAt = performance.now() + delay;
      renderLobby("곧 시작", `${matchup()}<div class="arena-count" data-count aria-hidden="true"></div>`, "대전이 곧 시작됩니다.", "countdown");
      const counter = lobby.querySelector("[data-count]");
      function tick() {
        if (!isActive()) return;
        const remaining = endsAt - performance.now();
        if (remaining <= 0) {
          if (settings.sound) audio.play("start");
          startGame("versus", { ...detail, opponent });
          return;
        }
        const count = Math.ceil(remaining / 1000);
        if (counter.textContent !== String(count)) {
          if (settings.sound) audio.play("tick");
          const number = document.createElement("span");
          number.textContent = count;
          counter.replaceChildren(number);
        }
        onlineTimer = setTimeout(tick, remaining - (count - 1) * 1000);
      }
      tick();
    });
    on("REMATCH", renderReady);
    on("REMATCH_WAITING", () => renderWaiting("재대전 대기 중", "상대의 응답을 기다리는 중…"));
    on("ERROR", (detail) => {
      clearTimeout(onlineTimer);
      countdown = false;
      client.close();
      const messages = { room_not_found: "해당 코드의 방을 찾을 수 없습니다.", room_full: "이미 두 플레이어가 입장했습니다.", insufficient_money: "참가자 중 판돈을 낼 머니가 부족해 대전이 취소됐어요.", stake_consent_required: "양쪽이 같은 판돈에 동의해야 해요." };
      renderEntry(messages[detail.error] || "온라인 연결에 실패했습니다. 다시 시도하세요.");
    });
    on("RECONNECTING", () => { lobby.querySelector("[data-online-status]").textContent = "연결을 복구하는 중…"; });
    on("RECONNECTED", () => { lobby.querySelector("[data-online-status]").textContent = "연결을 복구했습니다."; });

    async function connect(kind, form) {
      const offeredStake = kind === "join" ? 0 : form.elements.stake.valueAsNumber;
      if (!Number.isSafeInteger(offeredStake) || offeredStake < 0 || offeredStake > Math.min(1_000_000_000, readWallet(localStorage).balance)) {
        form.querySelector("[data-name-error]").textContent = "보유 머니 안에서 판돈을 입력해 주세요.";
        return;
      }
      const name = guestName();
      const code = kind === "join" ? form.elements.code.value.trim().toUpperCase() : null;
      const error = (!name ? "홈의 자플 프로필에서 이름을 설정해 주세요." : "") || (kind === "join" && !/^[A-Z0-9]{6}$/.test(code) ? "영문 또는 숫자 6자리 방 코드를 입력하세요." : "");
      if (error) {
        form.querySelector("[data-name-error]").textContent = error;
        return;
      }
      if (settings.sound || settings.warningSound) audio.unlock();
      displayName = name;
      updatePlayer();
      opponent = null;
      roomCode = "";
      renderWaiting(kind === "queue" ? "상대 찾는 중" : "방에 연결 중", "서버에 연결하는 중…");
      try {
        await client.connect(kind, code, displayName, offeredStake);
        if (isActive() && kind === "queue" && lobby.dataset.phase === "waiting") {
          lobby.querySelector("[data-online-status]").textContent = offeredStake ? "같은 판돈을 선택한 상대를 기다리는 중…" : "다른 플레이어를 기다리는 중…";
        }
      } catch {
        if (isActive()) {
          client.close();
          renderEntry("온라인 연결에 실패했습니다. 다시 시도하세요.");
        }
      }
    }
    renderEntry();
  }

  async function showSettings() { show("settings"); screens.settings.innerHTML = `<p class=blocks-kicker>SETTINGS</p><h2>HANDLING</h2>${[["das","DAS",100,300],["arr","ARR",0,100],["softDrop","SOFT DROP",10,100]].map(([key,label,min,max]) => `<label>${label}<input type=range min=${min} max=${max} value=${settings[key]} data-setting=${key}><output>${settings[key]} ms</output></label>`).join("")}<label class=toggle><input type=checkbox data-setting=effects ${settings.effects ? "checked" : ""}> EFFECTS</label><label class=toggle><input type=checkbox data-setting=shake ${settings.shake ? "checked" : ""}> SCREEN SHAKE</label><label class=toggle><input type=checkbox data-setting=warningSound ${settings.warningSound ? "checked" : ""}> 위험 경고음</label><label class=toggle><input type=checkbox data-setting=sound ${settings.sound ? "checked" : ""}> 게임 효과음</label><label>BACKGROUND<input type=file accept=image/* data-background></label><button data-action=reset-settings>RESET TO DEFAULT</button><button data-action=menu>BACK</button>`; screens.settings.querySelectorAll("[data-setting]").forEach((field) => field.addEventListener("input", () => { settings[field.dataset.setting] = field.type === "checkbox" ? field.checked : Number(field.value); field.nextElementSibling && (field.nextElementSibling.textContent = `${field.value} ms`); localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); })); screens.settings.querySelector("[data-action=reset-settings]").addEventListener("click", () => { settings = { ...DEFAULTS }; localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); showSettings(); }); screens.settings.querySelector("[data-action=menu]").addEventListener("click", () => show("menu")); screens.settings.querySelector("[data-background]").addEventListener("change", (event) => { const file = event.target.files[0]; if (!file?.type.startsWith("image/")) return; const reader = new FileReader(); reader.onload = () => { page.style.setProperty("--blocks-user-bg", `url(${reader.result})`); try { localStorage.setItem("zaply.blocks.background", reader.result); } catch {} }; reader.readAsDataURL(file); }); }
  page.style.setProperty("--blocks-landscape", `url("${assetUrl("/assets/tetris-mountain.jpg")}")`);
  const savedBackground = localStorage.getItem("zaply.blocks.background"); if (savedBackground) page.style.setProperty("--blocks-user-bg", `url(${savedBackground})`);
  root.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => { if (settings.sound || settings.warningSound) audio.unlock(); startGame(button.dataset.mode); }));
  root.addEventListener("click", (event) => { const action = event.target.closest("[data-action]")?.dataset.action; if (action === "home") go("/"); if (action === "menu") { ++runVersion; clearTimeout(onlineTimer); clearTimeout(resultTimer); controller?.stop(); multiplayerClient?.close(); show("menu"); } if (action === "pause") input?.actions.pause?.(); if (action === "settings") showSettings(); if (action === "leaderboards") go("/rankings?game=blocks"); if (["online", "room"].includes(action)) showOnline(action); });
  show("menu");
  return () => { profileEvents.abort(); ++runVersion; clearTimeout(onlineTimer); clearTimeout(resultTimer); controller?.stop(); input?.destroy(); multiplayerClient?.close(); audio.close(); document.title = "ZAPLY"; root.innerHTML = ""; };
}
