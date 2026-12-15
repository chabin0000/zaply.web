import test from "node:test";
import assert from "node:assert/strict";
import { InputController } from "../src/blocks/input/input-controller.js";

function keyboardTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, callback) { listeners.set(type, callback); },
    removeEventListener(type) { listeners.delete(type); },
    keydown(key) { listeners.get("keydown")({ key, preventDefault() {}, repeat: false }); },
    keyup(key) { listeners.get("keyup")({ key }); },
  };
}

test("the most recently pressed horizontal direction owns DAS and ARR while both directions are held", () => {
  const originalTimers = { setTimeout, clearTimeout, setInterval, clearInterval };
  const timers = { timeouts: [], intervals: [] };
  globalThis.setTimeout = (callback) => (timers.timeouts.push(callback), callback);
  globalThis.clearTimeout = () => {};
  globalThis.setInterval = (callback) => (timers.intervals.push(callback), callback);
  globalThis.clearInterval = () => {};
  try {
    const target = keyboardTarget();
    const actions = [];
    const input = new InputController(target, { left: () => actions.push("left"), right: () => actions.push("right") });
    input.setEnabled(true);

    target.keydown("ArrowLeft");
    target.keydown("ArrowRight");
    timers.timeouts.forEach((callback) => callback());
    timers.intervals.forEach((callback) => callback());

    assert.deepEqual(actions, ["left", "right", "right"]);
    input.destroy();
  } finally {
    Object.assign(globalThis, originalTimers);
  }
});

test("soft drop repeats at its configured rate and stops immediately on keyup", () => {
  const scheduled = [];
  const scheduler = {
    setTimeout(callback, delay) { const task = { callback, delay, cancelled: false }; scheduled.push(task); return task; },
    clearTimeout(task) { task.cancelled = true; },
    setInterval(callback, delay) { const task = { callback, delay, cancelled: false }; scheduled.push(task); return task; },
    clearInterval(task) { task.cancelled = true; },
  };
  const target = keyboardTarget();
  let drops = 0;
  const input = new InputController(target, { softDrop: () => { drops += 1; } }, { softDrop: 35, scheduler });
  try {
    input.setEnabled(true);
    target.keydown("ArrowDown");
    assert.equal(drops, 1);
    assert.equal(scheduled[0].delay, 35);
    scheduled[0].callback();
    assert.equal(scheduled[1].delay, 35);
    scheduled[1].callback();
    assert.equal(drops, 2);
    target.keyup("ArrowDown");
    assert.equal(scheduled[1].cancelled, true);
  } finally {
    input.destroy();
  }
});
