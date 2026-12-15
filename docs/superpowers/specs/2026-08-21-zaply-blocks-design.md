# ZAPLY BLOCKS Design

## Scope

기존 ZAPLY의 Access Gate, Firebase Auth, ZAPLY nickname, Home, Rankings, Notice와 Hosting을 유지한다. 첫 실제 게임 BLOCKS를 `/game/blocks`에 lazy-load하며 Solo 40 Lines/Marathon, 서버 기록, 공개 leaderboard, Casual 1V1과 Private Room을 추가한다. Ranked, MMR, ZAP Score 계산, 채팅, 모바일 UI는 만들지 않는다.

## Architecture

- Home bundle은 `src/app.js`만 포함한다. BLOCKS route에서 `public/blocks.js`와 scoped `blocks.css`를 처음 로드한다.
- 순수 게임 로직은 `src/blocks/core`, DOM 입력은 `input`, Canvas 표현은 `render`, 모드는 `modes`, 서버 연동은 `services`, 페이지 흐름은 `page.js`로 분리한다.
- 제공된 `TETR.IO.html`은 10x20 보드, 색, DAS 175ms, ARR 40ms, Lock Delay 220ms, 파괴 효과의 동작 기준이다. 명칭, 레이아웃, 전역 CSS는 복사하지 않는다.
- 기록 API는 기존 Worker와 D1을 확장한다. Access session으로 seeded run ticket을 발급하고 Firebase ID token + ZAPLY profile이 있는 사용자만 결과를 제출한다.
- Multiplayer는 같은 Worker의 Durable Object `BlocksLobby`가 WebSocket matchmaking, room, ready, seed, attack, garbage, KO, reconnect 상태를 중재한다. 공개 payload에는 nickname만 포함한다.

## Gameplay contracts

- 7-bag은 seed 기반 결정론적 PRNG를 쓴다.
- HOLD는 lock 전 1회, placedPieces는 lock 성공 시만 증가한다.
- SRS JLSTZ/I kick table과 O 처리, 최대 lock reset 15회를 적용한다.
- Pause는 gravity, lock, input repeat, elapsed time을 모두 정지한다.
- 40번째 line이 지워지는 같은 tick에서 `performance.now()` 기준 finalTimeMs를 고정한다.
- 결과 후 render loop를 멈추고, 효과는 logic을 기다리게 하지 않는다.

## Records and privacy

- `blocks_run_tickets`와 `blocks_records`를 별도 table로 둔다. 제출은 1회만 허용한다.
- Sprint는 time ASC, Marathon은 score DESC → lines DESC → duration ASC → created_at ASC로 정렬한다.
- leaderboard 응답은 nickname, metric, lines, duration, rank만 반환하고 UID/Google fields는 반환하지 않는다.
- Guest 결과는 sessionStorage에 보존하며 로그인과 기존 nickname flow 뒤 같은 runId로 제출한다.

## Integration

- 기존 BLOCKS featured/card만 route에 연결한다.
- 최근 실행 game id는 `zaply.recentGames.v1` localStorage에 저장한다.
- Rankings에 BLOCKS 40 Lines/Marathon 정의를 추가하되 경쟁 game 수가 1개이므로 ZAP Score는 비활성 상태를 유지한다.

## Verification

순수 engine/rotation/input/scoring/attack/garbage/leaderboard tests, Worker route tests, existing regression suite, build/code-splitting 검사, 1280x800 browser Solo/Result/Rankings/2-context multiplayer E2E를 수행한다.

