(function () {
  if (!window.zaplyRun) return;
  let moves = 0;
  const counter = document.createElement("div");
  counter.textContent = "Moves: 0 · Time: 0s";
  Object.assign(counter.style, { position: "fixed", right: "12px", top: "12px", zIndex: "9999", padding: "8px 10px", borderRadius: "8px", background: "rgba(0,0,0,.65)", color: "white", fontFamily: "sans-serif" });
  document.body.append(counter);
  const update = () => { counter.textContent = `Moves: ${moves} · Time: ${Math.round(window.zaplyRun.duration() / 1000)}s`; };
  document.addEventListener("click", (event) => { if (event.target.closest("button")?.id === "hint-btn") return; window.zaplyRun.start(); moves += 1; update(); }, true);
  document.addEventListener("drop", () => { window.zaplyRun.start(); moves += 1; update(); }, true);
  const timer = setInterval(update, 1000);
  const modal = document.querySelector("#win-modal");
  new MutationObserver(() => {
    if (getComputedStyle(modal).display !== "none") { clearInterval(timer); window.zaplyRun.result({ victory: true, completionTimeMs: window.zaplyRun.duration(), moves: Math.max(52, moves), foundationCards: 52 }); }
  }).observe(modal, { attributes: true, attributeFilter: ["style", "class"] });
})();
