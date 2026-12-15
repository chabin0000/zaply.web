import test from "node:test";
import assert from "node:assert/strict";
import { isValidRoomCode, parseInputMessage } from "../src/games/gun-mayhem-multiplayer.js";
import { isValidGunMayhemSignal } from "../worker/src/gun-mayhem-lobby.js";

test("Gun Mayhem 방 코드는 정확히 6자리 숫자만 허용한다", () => {
  assert.equal(isValidRoomCode("482731"), true);
  assert.equal(isValidRoomCode("12345"), false);
  assert.equal(isValidRoomCode("12A456"), false);
});

test("변경 기반 입력 패킷을 검증한다", () => {
  const message = parseInputMessage(JSON.stringify({ type: "INPUT", seq: 104, action: "RIGHT", pressed: true }));
  assert.deepEqual(message, { type: "INPUT", seq: 104, action: "RIGHT", pressed: true });
  assert.equal(parseInputMessage(JSON.stringify({ type: "INPUT", seq: 105, action: "ADMIN", pressed: true })), null);
});

test("전체 입력 상태 패킷은 모든 액션의 boolean 값을 요구한다", () => {
  const state = { UP: false, LEFT: false, DOWN: false, RIGHT: true, SHOOT: false, SPECIAL: false };
  assert.deepEqual(parseInputMessage(JSON.stringify({ type: "INPUT_STATE", seq: 211, state })), { type: "INPUT_STATE", seq: 211, state });
  assert.equal(parseInputMessage(JSON.stringify({ type: "INPUT_STATE", seq: 212, state: { RIGHT: true } })), null);
});

test("온라인 신호 서버는 허용된 WebRTC 신호와 수신 대상을 검증한다", () => {
  assert.equal(isValidGunMayhemSignal({ type: "OFFER", target: "e8ee65ae-dd25-4748-b930-535249114401" }), true);
  assert.equal(isValidGunMayhemSignal({ type: "INPUT", target: "e8ee65ae-dd25-4748-b930-535249114401" }), false);
  assert.equal(isValidGunMayhemSignal({ type: "ICE", target: "not-a-peer" }), false);
});
