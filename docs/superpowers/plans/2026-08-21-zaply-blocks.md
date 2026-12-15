# ZAPLY BLOCKS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 ZAPLY에 lazy-loaded BLOCKS Solo, leaderboard, Casual 1V1, Private Room을 실제 동작하도록 통합한다.

**Architecture:** 순수 Canvas 게임 엔진과 UI/효과/네트워크를 분리하고, 기존 Worker+D1을 기록 서버로 확장하며 Durable Object를 WebSocket 중재자로 사용한다.

**Tech Stack:** Vanilla JavaScript ES modules, Canvas 2D, esbuild, Firebase Auth, Cloudflare Worker, D1, Durable Objects, Node test runner.

**Spec:** `docs/superpowers/specs/2026-08-21-zaply-blocks-design.md`

## Global Constraints

- Existing ZAPLY UI/Auth/Access Gate/Notice/Hosting remains backward compatible.
- DAS 175ms, ARR 40ms, Lock Delay 220ms, 10x20 board.
- Public identity is ZAPLY nickname only.
- Home must not load the BLOCKS engine.
- No Ranked/MMR/ZAP Score calculation/chat/mobile UI.

---

### Task 1: Deterministic engine foundation

**Files:** Create `src/blocks/core/{constants,pieces,randomizer,board,rotation,engine}.js`; test `tests/blocks-core.test.mjs`, `tests/blocks-srs.test.mjs`.

- [ ] Write failing tests for seeded 7-bag, collision, HOLD once, hard drop, top-out, SRS kicks, lock reset cap and placedPieces.
- [ ] Run focused tests and verify failures are caused by missing contracts.
- [ ] Implement the pure engine with injectable monotonic clock and event output.
- [ ] Run focused tests until green.

### Task 2: Modes, scoring and versus rules

**Files:** Create `src/blocks/modes/{sprint40,marathon}.js`, `src/blocks/multiplayer/{attack,garbage,protocol}.js`; test `tests/blocks-modes.test.mjs`, `tests/blocks-versus.test.mjs`.

- [ ] Write failing tests for exact 40-line final time, PPS, Marathon scoring, attack/cancel/garbage and protocol sequence validation.
- [ ] Implement deterministic mode and versus functions without DOM dependencies.
- [ ] Verify focused and core tests.

### Task 3: Canvas page and ZAPLY integration

**Files:** Create `src/blocks/{page,blocks.css}`, `src/blocks/input/input-controller.js`, `src/blocks/render/{renderer,effects}.js`, `src/blocks/services/{recent,pending,api}.js`; modify `src/app.js`, `scripts/build.mjs`, `public/styles.css`.

- [ ] Write failing integration tests for `/game/blocks`, lazy output, existing BLOCKS link, Recently Played and pending result recovery.
- [ ] Build menu, 40 Lines, Marathon, Settings, pause/result UI and scoped Canvas rendering.
- [ ] Connect existing auth/nickname callbacks, cards, PLAY NOW, Rankings links and local recent history.
- [ ] Verify Home bundle contains no engine code and all existing tests remain green.

### Task 4: Run tickets and leaderboards

**Files:** Create `worker/migrations/0002_blocks.sql`, `worker/src/{blocks-records,blocks-route}.js`, `src/blocks/services/leaderboard.js`; modify `worker/src/index.js`, `src/domain/rankings.js`, `src/app.js`.

- [ ] Write failing Worker tests for access-only ticket, authenticated one-shot submit, invalid/duplicate run, PB, sorting, TOP 5 + My Rank and privacy projection.
- [ ] Implement D1 queries and validation bounds, then connect guest/member result flows.
- [ ] Apply migration and verify public leaderboard plus authenticated submission on staging/production endpoints.

### Task 5: Casual 1V1 and Private Room

**Files:** Create `worker/src/blocks-lobby.js`, `src/blocks/multiplayer/client.js`; modify `worker/src/index.js`, `worker/wrangler.jsonc`, `src/blocks/page.js`.

- [ ] Write failing tests for matchmaking, same seed, room max-two, ready/start, sequence ordering, garbage cancellation, KO, rematch and privacy.
- [ ] Implement authenticated WebSocket upgrade and Durable Object state machine.
- [ ] Add 1V1/room UI, enemy snapshots at 150ms, reconnect grace and result screens.
- [ ] Deploy Worker and verify with two browser contexts.

### Task 6: Final regression, performance and deployment

**Files:** Modify only files revealed by failures.

- [ ] Run syntax/typecheck, all unit/integration tests and production build.
- [ ] Verify Access Gate, Home, Auth, nickname, sign-out, Notice, Rankings and cards.
- [ ] Verify BLOCKS menu/Solo/result/leaderboard/multiplayer at 1280x800 and no horizontal overflow.
- [ ] Inspect console/network privacy, render-loop stop and gameplay responsiveness.
- [ ] Deploy Worker migration/DO and Firebase Hosting, then repeat production smoke tests.

