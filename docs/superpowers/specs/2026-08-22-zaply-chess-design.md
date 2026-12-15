# ZAPLY CHESS Design

## Scope

Add CHESS as an independently bundled ZAPLY game at `/game/chess` without changing the behavior of Access Gate, BLOCKS, Flash games, existing HTML games, rankings, or Firebase Hosting. CHESS exposes exactly four entry choices: rated `PLAY ONLINE` at 10+0, unrated `LOCAL 1V1` at 10+0, unrated `VS AI` with EASY/MEDIUM/HARD, and the CHESS Rating leaderboard. It does not add accounts, private rooms, alternative time controls, chat, seasons, spectators, or rating-based matchmaking.

## Dependencies and licensing

- Use `chess.js` 1.4.0 as the shared legal-move and terminal-state engine in the browser bundle and Worker bundle. It is BSD-2-Clause and its license is copied under `licenses/chess.js/` and referenced from `THIRD_PARTY_NOTICES.md`.
- Use `stockfish` 18.0.8 from `nmrugg/stockfish.js`, specifically the approximately 7 MB lite single-threaded browser build. It is a maintained WebAssembly build derived from official Stockfish 18 and is GPL-3.0. The exact package version, `Copying.txt`, upstream URL, package integrity, and corresponding source/build instructions are preserved under `licenses/stockfish/` and `THIRD_PARTY_NOTICES.md`.
- The Stockfish JavaScript loader and WASM are copied to `public/chess/engine/` as unmodified third-party artifacts. ZAPLY integration remains in a separate `src/chess/ai/stockfish-client.js` Web Worker wrapper.
- Stockfish is never included in `app.js` or `chess.js`; it is fetched only after the player chooses an AI difficulty.

## Frontend architecture

`src/app.js` treats CHESS like BLOCKS: the Game Registry entry has `type: "native"`, but route dispatch imports `/chess.js` only for `/game/chess`. `scripts/build.mjs` creates the separate CHESS bundle and copies `src/chess/chess.css` to `public/chess.css`. Build validation rejects chess.js or Stockfish symbols in the Home bundle.

`src/chess/` is split by responsibility:

- `core/game.js`: wrapper around `chess.js`, exposing legal destinations, move application, FEN, history, check state, promotion requirements, and normalized terminal reasons.
- `core/clock.js`: monotonic 10+0 clock model used by local and client display code. Online snapshots always reconcile against authoritative server timestamps.
- `render/board.js`: fixed-orientation 8x8 DOM board, click-to-move, legal-move and last-move highlights, promotion chooser, and Unicode chess pieces. Drag-and-drop is excluded from this phase.
- `local/local-game.js`: two-player local controller with Player 2 above, fixed board in the center, and Player 1 below. Names are match-local and never transmitted.
- `ai/stockfish-client.js`: Web Worker lifecycle and UCI protocol. EASY uses `UCI_LimitStrength=true`, Elo 800 and shallow/movetime limits; MEDIUM uses Elo 1200 and moderate limits; HARD uses Elo 1800 and larger limits. Worker termination occurs on result, menu return, or route cleanup.
- `multiplayer/client.js`: persistent identity bootstrap, short chess session acquisition, WebSocket reconnect, sequence numbering, move/resign/draw messages, clock reconciliation, and route cleanup.
- `page.js`: menu and screen coordination only. It does not implement chess rules.

The board remains white-at-bottom in Local 1V1 for the whole match. Only the upper Player 2 information panel may be rotated 180 degrees. Online orientation is the authenticated player's color. All modes support click source then destination, promotion selection, resign, and a minimal result screen.

## Persistent guest identity

The browser stores one opaque long-lived credential in `localStorage` under a CHESS-specific key. `POST /v1/chess/guest` requires a valid Access Gate bearer token and issues a server-generated random `guestId` plus an HMAC-signed credential. The credential includes version, guestId, issuedAt, and expiresAt; it never places the credential in a URL. A dedicated `CHESS_GUEST_SECRET` signs and verifies credentials.

`POST /v1/chess/name` verifies both Access Gate and guest credential, validates 3-16 characters against `^[A-Za-z0-9_가-힣]{3,16}$`, normalizes with Unicode NFC and locale-independent lowercase, then claims the name through the D1 unique index. The client may propose a display name but cannot choose a guestId. `POST /v1/chess/session` verifies the guest credential and issues a 30-minute signed WebSocket session tied to that guestId.

No persistent credential, guestId, or short session is returned by public leaderboard endpoints. UI and WebSocket messages expose display name and rating only.

## D1 model and atomic rating updates

Migration `worker/migrations/0005_chess.sql` creates:

- `chess_players(guest_id PRIMARY KEY, display_name, display_name_normalized UNIQUE, rating DEFAULT 1000, games_played DEFAULT 0, wins DEFAULT 0, draws DEFAULT 0, losses DEFAULT 0, created_at, updated_at, last_played_at)`.
- `chess_matches(match_id PRIMARY KEY, white_guest_id, black_guest_id, white_rating_before, black_rating_before, white_rating_after, black_rating_after, result, termination, started_at, ended_at, rated_applied DEFAULT 0)`.

The sole global `ChessLobby` Durable Object serializes match completion. On a terminal result it asks `ChessRepository.applyRatedResult()` to run one D1 batch containing a conditional match insert/update and both player updates. A unique match ID and `rated_applied = 0` guard make result application idempotent. Repository tests simulate retries and require that the second call changes no rating or statistics.

Elo uses expected score `1 / (1 + 10 ** ((opponentRating - rating) / 400))`. Each player's K factor is based on games played before this match: 96 for games 0-4, otherwise 64. Win/loss/draw use scores 1/0/0.5. Rounded ratings are clamped to a minimum of 100. Matchmaking ignores rating.

The leaderboard includes only players with at least three completed rated games and sorts by `rating DESC, games_played DESC, updated_at ASC, guest_id ASC`. Rows expose rank, displayName, rating, wins, draws, losses, and gamesPlayed.

## Online state and protocol

`ChessLobby` is a separate Durable Object binding from `BlocksLobby`. It owns a FIFO queue and active match records. Queue join is idempotent, stale/disconnected entries are removed, and a guest cannot match itself. Colors are assigned using a server random bit.

Each active match holds matchId, both private guest IDs, public player data, `chess.js` position, UCI move history, turn, 600000 ms clocks, lastMoveAt, status, result, last sequence per player, socket presence, and disconnect timestamps. State needed for reconnect is persisted to Durable Object storage after each accepted move and terminal event.

Protocol messages are event based: `AUTH`, `QUEUE_JOIN`, `MATCH_FOUND`, `READY`, `MATCH_START`, `MOVE`, `MOVE_ACCEPTED`, `CLOCK_SYNC`, `RESIGN`, `DRAW_OFFER`, `DRAW_RESPONSE`, `GAME_OVER`, `RECONNECT`, `PING`, and `ERROR`. The server rejects malformed JSON, oversized messages, unauthenticated sockets, duplicate/out-of-order sequence numbers, wrong-turn moves, illegal moves, moves after termination, and moves received after authoritative timeout.

On each legal move the server deducts elapsed wall time from the moving side, applies the UCI move through `chess.js`, persists state, checks every terminal rule, and broadcasts the accepted move plus authoritative FEN, turn, clocks, and server timestamp. Periodic full board snapshots are not sent. A low-frequency clock sync may be sent while idle; client animation interpolates locally.

Disconnect does not pause the clock. Reconnect within 15 seconds restores the match snapshot. After grace expiry the disconnected player forfeits unless their clock already expired, in which case timeout is the termination reason. Result and rating application happen only in the Durable Object.

## AI behavior

AI games use the same browser rules wrapper and fixed 10+0 local clock but never contact Worker APIs. The Stockfish Worker receives FEN and UCI commands, returns one `bestmove`, and the browser validates that move through `chess.js` before applying it. EASY, MEDIUM, and HARD differ by both `UCI_Elo` and search budget so difficulty remains visible on Chromebook hardware. While Stockfish thinks, board rendering and the player's clock remain responsive.

If WebAssembly or Worker initialization fails, the UI displays an AI-unavailable error and returns to the CHESS menu; it does not silently substitute a perfect synchronous engine or affect Online/Local modes.

## Rankings and Home integration

The Game Registry adds CHESS with route `/game/chess`, `featured: false`, `popular: true`, `multiplayer: true`, and rankings `["rating"]`. Recently Played uses the existing shared storage. `RANKING_DEFINITIONS` adds one CHESS Rating card. CHESS leaderboard rendering includes RATING/W/D/L while existing game leaderboard markup remains backward compatible.

Home must not request `/chess.js`, `chess.js` dependency code, Stockfish loader, or Stockfish WASM. Only opening `/game/chess` loads the CHESS bundle; only selecting VS AI loads Stockfish.

## Error handling and security

All CHESS POST routes require Access Gate, and identity-mutating routes additionally require the guest credential. WebSocket authentication uses the short session in the first message and never a query parameter. Names are validated on both sides and escaped on render. Durable Object authority prevents client-submitted results, clocks, ratings, or positions from becoming authoritative.

Malformed requests return stable error codes without secrets or stack traces. Route cleanup closes WebSockets, clears timers/listeners, and terminates Stockfish. Existing BLOCKS bindings, endpoints, migrations, and runtime code are not modified except for shared top-level routing and build registration.

## Test and release strategy

Development follows red-green-refactor. Tests cover all chess rules, clock boundaries, Elo cases, nickname normalization/uniqueness, credential tampering, FIFO matchmaking independent of rating, self-match prevention, legal/illegal move processing, duplicate sequence rejection, timeout, resign, checkmate, draw reasons, idempotent D1 result application, disconnect/reconnect, Local fixed orientation, Local/AI rating isolation, Stockfish difficulty commands, lazy loading, cleanup, Rankings rendering, and BLOCKS regressions.

Release order is: install pinned dependencies and licenses; implement/test pure rules and Elo; implement/test D1 repositories and identity routes; implement/test Durable Object state; implement/test UI Local mode; integrate/test AI; integrate/test Online; add Registry/Rankings; run full tests/typecheck/build; apply D1 migration; deploy Worker; deploy Firebase Hosting; then run two-browser Production E2E for matchmaking, legal move synchronization, resign/result/Elo/leaderboard, reconnect, all Local/AI levels, lazy loading, and existing BLOCKS/rankings smoke tests.

Production deployment is not complete unless the deployed Worker binding, migration, Firebase bundle, Stockfish same-origin assets, and two independent browser sessions are all verified. Any unverified or failing item must be reported rather than marked complete.
