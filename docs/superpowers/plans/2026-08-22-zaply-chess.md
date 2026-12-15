# ZAPLY CHESS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a lazy-loaded CHESS game with standard rules, fixed-board Local 1V1, three Stockfish WASM AI levels, server-authoritative rated 10+0 online play, persistent guest identity, Elo, and a CHESS leaderboard.

**Architecture:** A separate `src/chess/` frontend bundle uses `chess.js` for rules and rendering. A separate `ChessLobby` Durable Object uses the same rules dependency to validate moves and own clocks/results, while `chess-route.js` and `chess-repository.js` manage signed identities and D1 persistence. Stockfish remains an independently fetched same-origin Worker/WASM artifact.

**Tech Stack:** Vanilla JavaScript, esbuild, chess.js 1.4.0, Stockfish.js 18.0.8 lite single-threaded WASM, Cloudflare Workers/Durable Objects/D1, Firebase Hosting, Node test runner.

**Spec:** `docs/superpowers/specs/2026-08-22-zaply-chess-design.md`

## Global Constraints

- Online is exactly rated 10+0 with FIFO matchmaking that ignores rating.
- Local 1V1 and EASY/MEDIUM/HARD AI never update rating or leaderboard statistics.
- Home must not contain CHESS rules or Stockfish and must not preload CHESS/Stockfish assets.
- Server validates guest identity, names, moves, clocks, result, and rating.
- Existing Access Gate, BLOCKS, Flash games, HTML games, rankings, Worker APIs, D1 data, and Firebase target remain backward compatible.
- Tests are written and observed failing before production code for each behavior.
- Git commits are attempted only if the existing `.git` metadata becomes usable; current missing index/lock behavior must not be repaired destructively.

---

### Task 1: Pin rules dependency and license boundary

**Files:**
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Create: `licenses/chess.js/LICENSE`
- Create: `licenses/stockfish/Copying.txt`
- Create: `licenses/stockfish/SOURCE.md`
- Modify: `THIRD_PARTY_NOTICES.md`
- Test: `tests/chess-platform.test.mjs`

**Interfaces:**
- Consumes: npm package `chess.js@1.4.0`; npm package artifacts from `stockfish@18.0.8`.
- Produces: importable `Chess` class and documented Stockfish artifact provenance.

- [ ] **Step 1: Write a failing dependency/license test**

```js
test("CHESS dependencies are pinned and redistribution notices exist", async () => {
  const pkg = JSON.parse(await readFile("package.json", "utf8"));
  assert.equal(pkg.dependencies["chess.js"], "1.4.0");
  await access("licenses/chess.js/LICENSE");
  await access("licenses/stockfish/Copying.txt");
  assert.match(await readFile("licenses/stockfish/SOURCE.md", "utf8"), /stockfish\.js.*18\.0\.8/i);
});
```

- [ ] **Step 2: Run `node --test tests/chess-platform.test.mjs` and verify missing dependency/license failure**
- [ ] **Step 3: Install exact packages, copy upstream license texts, record package integrity and exact source/build URL, and update third-party notices**
- [ ] **Step 4: Re-run the test and verify PASS**

### Task 2: Standard chess rules wrapper

**Files:**
- Create: `src/chess/core/game.js`
- Test: `tests/chess-rules.test.mjs`

**Interfaces:**
- Produces: `ChessGame`, `normalizeTermination(chess)`, `squareColor(index)`, `uciMove(move)`.
- `ChessGame` exposes `fen()`, `turn()`, `board()`, `legalMoves(square?)`, `move({from,to,promotion})`, `undo()`, `history()`, `isCheck()`, and `result()`.

- [ ] **Step 1: Write failing tests for normal/illegal movement, check, Fool's Mate, stalemate, both castlings, en passant, promotion, threefold repetition, fifty-move draw, and insufficient material**

```js
test("Fool's Mate is normalized as black checkmate", () => {
  const game = new ChessGame();
  for (const move of ["f3", "e5", "g4", "Qh4#"]) game.moveSan(move);
  assert.deepEqual(game.result(), { outcome: "black", termination: "checkmate" });
});
```

- [ ] **Step 2: Run `node --test tests/chess-rules.test.mjs` and verify exports are missing**
- [ ] **Step 3: Implement the smallest wrapper around `chess.js`, translating thrown illegal moves to `null` and mapping all terminal states**
- [ ] **Step 4: Re-run tests and verify PASS**

### Task 3: Clock and Elo primitives

**Files:**
- Create: `src/chess/core/clock.js`
- Create: `worker/src/chess-rating.js`
- Test: `tests/chess-clock.test.mjs`
- Test: `tests/chess-rating.test.mjs`

**Interfaces:**
- Produces: `ChessClock({initialMs, now})` with `start`, `switchTurn`, `snapshot`, `timeout`, `stop`.
- Produces: `expectedScore(rating, opponentRating)`, `kFactor(gamesPlayed)`, `calculateRatedResult(white, black, result)`.

- [ ] **Step 1: Write failing clock tests for 600000 ms start, active-side deduction, zero increment, background reconciliation, and timeout**
- [ ] **Step 2: Write failing Elo tests for 1000/1000 win and draw, large rating difference, K=96 games 0-4, K=64 game 5+, and rating floor 100**
- [ ] **Step 3: Run both test files and verify missing implementation failures**
- [ ] **Step 4: Implement monotonic clock snapshots and server Elo formulas without UI or D1 concerns**
- [ ] **Step 5: Re-run tests and verify PASS**

### Task 4: Persistent guest identity and D1 schema

**Files:**
- Create: `worker/migrations/0005_chess.sql`
- Create: `worker/src/chess-credential.js`
- Create: `worker/src/chess-display-name.js`
- Create: `worker/src/chess-repository.js`
- Create: `worker/src/chess-route.js`
- Modify: `worker/src/index.js`
- Test: `tests/chess-identity.test.mjs`
- Test: `tests/chess-repository.test.mjs`

**Interfaces:**
- Produces: `createGuestCredential`, `verifyGuestCredential`, `createChessSession`, `verifyChessSession`.
- Produces: `validateChessDisplayName`, `normalizeChessDisplayName`.
- Produces: `D1ChessRepository.createGuest`, `claimName`, `getPlayer`, `leaderboard`, `applyRatedResult`.
- Produces routes: `POST /v1/chess/guest`, `/v1/chess/name`, `/v1/chess/session`; `GET /v1/chess/me`, `/v1/chess/leaderboard`.

- [ ] **Step 1: Write failing tests for signed credentials, tampering, expiry, server-generated guest ID, name rules, case-insensitive duplicate names, and no credential leakage**
- [ ] **Step 2: Write failing repository tests for default rating, three-game leaderboard threshold, sort order, W/D/L statistics, and idempotent duplicate match application**
- [ ] **Step 3: Run the focused tests and verify expected missing-module failures**
- [ ] **Step 4: Implement migration with unique normalized name and match ID constraints**
- [ ] **Step 5: Implement HMAC credentials and 30-minute chess sessions using a dedicated `CHESS_GUEST_SECRET`**
- [ ] **Step 6: Implement repository D1 batches and routes protected by Access Gate plus guest credential**
- [ ] **Step 7: Re-run focused tests and existing Worker tests; verify PASS**

### Task 5: Server-authoritative chess match state

**Files:**
- Create: `worker/src/chess-lobby-state.js`
- Test: `tests/chess-lobby.test.mjs`

**Interfaces:**
- Produces: `ChessLobbyState({id,random,now,repository})` with `joinQueue`, `ready`, `move`, `resign`, `offerDraw`, `respondDraw`, `disconnect`, `reconnect`, `forfeit`, `tick`, and `matchFor`.
- Events use `{to, message:{type,timestamp,payload}}` and never expose guest IDs.

- [ ] **Step 1: Write failing FIFO tests proving 1750 can immediately match 920, duplicate join is ignored, self-match is impossible, and colors are server-assigned**
- [ ] **Step 2: Write failing match tests for READY/start, legal move/FEN sync, illegal move rejection, wrong turn, duplicate sequence, checkmate, stalemate, repetition, fifty-move, insufficient material, resign, draw acceptance, and post-game move rejection**
- [ ] **Step 3: Write failing timer/reconnect tests for authoritative timeout, clock continuing while disconnected, 15-second grace, reconnect snapshot, and result application once**
- [ ] **Step 4: Run `node --test tests/chess-lobby.test.mjs` and verify missing implementation**
- [ ] **Step 5: Implement in-memory state with `chess.js`, persist active snapshots through an injected storage adapter, and call repository result application only from terminal transitions**
- [ ] **Step 6: Re-run tests and verify PASS**

### Task 6: Chess Durable Object WebSocket adapter

**Files:**
- Create: `worker/src/chess-lobby.js`
- Modify: `worker/src/index.js`
- Modify: `worker/wrangler.jsonc`
- Test: `tests/chess-online.test.mjs`

**Interfaces:**
- Adds `CHESS_LOBBY` binding and exported `ChessLobby` class.
- WebSocket endpoint: `/v1/chess/multiplayer`; first message `AUTH` contains only short chess session and action `queue` or `reconnect`.

- [ ] **Step 1: Write failing adapter tests for upgrade-only endpoint, mandatory AUTH, malformed/oversized message rejection, session-bound guest identity, duplicate socket replacement, move routing, ping/pong, and cleanup**
- [ ] **Step 2: Run focused tests and verify route/class failures**
- [ ] **Step 3: Implement the adapter and add a new Durable Object migration tag without changing `BlocksLobby` binding/migration**
- [ ] **Step 4: Re-run focused and all Worker tests; verify PASS**

### Task 7: CHESS board, menu, and Local 1V1

**Files:**
- Create: `src/chess/render/board.js`
- Create: `src/chess/local/local-game.js`
- Create: `src/chess/page.js`
- Create: `src/chess/chess.css`
- Test: `tests/chess-ui.test.mjs`
- Test: `tests/chess-local.test.mjs`

**Interfaces:**
- Produces: `createChessBoard(element,{orientation,onMove})`, `mountLocalGame(root,options)`, `mountChessPage(root,context)`.
- `mountChessPage` returns cleanup that removes listeners/timers and closes mode controllers.

- [ ] **Step 1: Write failing markup/state tests for exact menu choices, 8x8 board, click-to-move, legal and last-move highlights, promotion chooser, fixed white orientation, Player 2 top/Player 1 bottom, 10-minute clocks, and no network/rating calls**
- [ ] **Step 2: Run focused tests and verify modules are absent**
- [ ] **Step 3: Implement accessible DOM board and Local controller with Korean comments around clock and orientation invariants**
- [ ] **Step 4: Implement menu/result/resign flows without extra time controls or modes**
- [ ] **Step 5: Re-run focused tests and verify PASS**

### Task 8: Stockfish Worker AI integration

**Files:**
- Create: `src/chess/ai/stockfish-client.js`
- Copy: `public/chess/engine/stockfish-18-lite-single.js`
- Copy: `public/chess/engine/stockfish-18-lite-single.wasm`
- Test: `tests/chess-ai.test.mjs`

**Interfaces:**
- Produces: `AI_LEVELS`, `StockfishClient({WorkerClass,url})` with `ready`, `chooseMove(fen,level)`, `stop`, `terminate`.
- Difficulty commands include `UCI_LimitStrength`, `UCI_Elo`, and distinct `go movetime`/depth budgets.

- [ ] **Step 1: Write failing tests for EASY/MEDIUM/HARD distinct UCI commands, bestmove parsing, stale response rejection, Worker-only execution, invalid move rejection, and termination cleanup**
- [ ] **Step 2: Run focused tests and verify missing implementation/assets**
- [ ] **Step 3: Copy exact pinned single-threaded lite artifacts and implement asynchronous UCI worker wrapper**
- [ ] **Step 4: Integrate AI mode with the board and shared rules wrapper; never call rating/network code**
- [ ] **Step 5: Re-run AI and UI tests and verify PASS**

### Task 9: Online browser client and rated UI

**Files:**
- Create: `src/chess/services/api.js`
- Create: `src/chess/multiplayer/client.js`
- Modify: `src/chess/page.js`
- Modify: `src/chess/chess.css`
- Test: `tests/chess-client.test.mjs`
- Test: `tests/chess-integration.test.mjs`

**Interfaces:**
- Produces: `loadChessGuest`, `claimChessName`, `createChessSession`, `loadChessPlayer`, `loadChessLeaderboard`.
- Produces: `ChessMultiplayerClient` events `MATCH_FOUND`, `MATCH_START`, `MOVE_ACCEPTED`, `CLOCK_SYNC`, `GAME_OVER`, `RECONNECTING`, `RECONNECTED`, `ERROR`.

- [ ] **Step 1: Write failing tests for opaque credential storage, header-only authentication, unique-name claim flow, FIFO queue UI, legal move send, server snapshot render, smooth clock reconciliation, resign, draw, reconnect, play-again queue, and cleanup**
- [ ] **Step 2: Run focused tests and verify missing implementation**
- [ ] **Step 3: Implement API/client modules and wire exact ONLINE 10 MIN flow into page controller**
- [ ] **Step 4: Render rating-before/after/delta and W/D/L-safe escaped player data on result screen**
- [ ] **Step 5: Re-run focused tests and verify PASS**

### Task 10: Registry, lazy bundle, Rankings, and Home integration

**Files:**
- Modify: `src/domain/games.js`
- Modify: `src/domain/rankings.js`
- Modify: `src/app.js`
- Modify: `scripts/build.mjs`
- Modify: `public/styles.css` only if CHESS card fallback needs an existing motif label
- Test: `tests/chess-platform.test.mjs`
- Test: `tests/app.test.mjs`
- Test: `tests/ui-foundation.test.mjs`

**Interfaces:**
- Adds Game Registry `chess` route and Ranking Definition `chess-rating`.
- Produces `/chess.js`, `/chess.css`; keeps `/app.js` free of CHESS/Stockfish engines.

- [ ] **Step 1: Write failing tests for `/game/chess`, one CHESS card, Recently Played compatibility, Rating definition, W/D/L leaderboard markup, and no CHESS/Stockfish symbols or requests in Home bundle**
- [ ] **Step 2: Run focused tests and verify failures**
- [ ] **Step 3: Add registry/ranking entries and CHESS-specific lazy route mount without changing BLOCKS dispatch**
- [ ] **Step 4: Add build entry/copy and validation that Home excludes `Chess`, UCI, and Stockfish**
- [ ] **Step 5: Re-run focused tests and verify PASS**

### Task 11: Full verification and local browser E2E

**Files:**
- Modify only files required by defects reproduced through a failing test.

**Interfaces:**
- Validates all preceding tasks as one product.

- [ ] **Step 1: Run `pnpm test`, `pnpm typecheck`, and `pnpm build` with the bundled Node runtime on PATH**
- [ ] **Step 2: Serve `public/` locally and verify 1280x800 menu, Local fixed orientation, all rules, Local clocks, and result isolation**
- [ ] **Step 3: Verify EASY/MEDIUM/HARD each returns legal moves without main-thread freeze and that leaving route terminates Worker**
- [ ] **Step 4: Run two independent browser sessions against local Worker dev for FIFO matchmaking, color assignment, legal move sync, illegal packet, timeout, resign, checkmate, disconnect/reconnect, refresh/rejoin, Elo, and leaderboard threshold**
- [ ] **Step 5: Verify Home and non-CHESS routes do not fetch CHESS/Stockfish assets and smoke-test Access Gate, BLOCKS modes/online, existing games, and Rankings**

### Task 12: Production migration, deployment, and E2E

**Files:**
- No source changes unless a Production defect is first reproduced by a failing test.

**Interfaces:**
- Publishes Worker/D1 and Firebase Hosting to existing `zaply-access` and `zaplyhub` targets.

- [ ] **Step 1: Confirm D1 database ID, Durable Object bindings, Firebase project, and Hosting target from checked-in config**
- [ ] **Step 2: Generate and set `CHESS_GUEST_SECRET` without printing it, then apply `0005_chess.sql` to the configured remote D1 database**
- [ ] **Step 3: Deploy Worker and verify guest/name/session/leaderboard endpoints plus WebSocket upgrade**
- [ ] **Step 4: Deploy Firebase Hosting and verify `/game/chess`, CHESS bundle/CSS, and same-origin Stockfish JS/WASM HTTP 200**
- [ ] **Step 5: Use two independent Production browser sessions to complete a rated match and verify Elo changes exactly once and leaderboard admission after three games**
- [ ] **Step 6: Verify Local and all three AI levels, fullscreen/layout, cleanup, Home lazy loading, BLOCKS regression, existing Rankings, and fatal-console/critical-404 absence**
- [ ] **Step 7: Report only directly verified results and explicitly list any unverified environment-dependent item**
