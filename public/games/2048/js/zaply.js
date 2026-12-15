(function () {
  if (!window.zaplyRun || !new URLSearchParams(location.search).has("runId")) return;
  localStorage.removeItem("gameState");
  const directions = ["UP", "RIGHT", "DOWN", "LEFT"];
  const originalMove = GameManager.prototype.move;
  GameManager.prototype.move = function (direction) {
    window.zaplyRun.action(directions[direction]);
    const result = originalMove.call(this, direction);
    if (this.over || this.won) {
      const maxTile = Math.max.apply(null, this.grid.cells.flat().filter(Boolean).map(function (tile) { return tile.value; }));
      window.zaplyRun.result({ score: this.score, maxTile: maxTile || 2, victory: Boolean(this.won) });
    }
    return result;
  };
})();
