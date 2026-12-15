# ZAPLY Anonymous Display Name Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove Google/member dependencies from active ZAPLY flows and save BLOCKS records and multiplayer names without login.

**Architecture:** Keep the Access Gate as the sole admission boundary. Solo records use one-shot run tickets plus validated per-record names; multiplayer uses an Access-Gate-protected short-lived anonymous session token and private session player ID.

**Tech Stack:** Vanilla JavaScript, Canvas 2D, esbuild, Cloudflare Worker/Durable Object/D1, Firebase Hosting, Node test runner

**Spec:** `docs/superpowers/specs/2026-08-21-zaply-anonymous-display-name-design.md`

## Global Constraints

- Preserve Access Gate and all existing BLOCKS gameplay constants and rules.
- Display names are trimmed, 3-16 Korean/English/digit/underscore characters, and duplicates are allowed.
- Never place referral codes or session tokens in frontend source or WebSocket URLs.
- Never delete existing profile or record data.
- Do not add any replacement login, account, profile, ranked, MMR, chat, or ZAP Score system.

---

### Task 1: Shared display-name and local-result state

**Files:**
- Create: `src/blocks/services/display-name.js`
- Create: `src/blocks/services/local-best.js`
- Create: `worker/src/display-name.js`
- Modify: `tests/blocks-integration.test.mjs`

**Interfaces:**
- Produces: `validateDisplayName(value)`, `normalizeDisplayName(value)`, `saveLastDisplayName(storage, value)`, `loadLastDisplayName(storage)`, `updateLocalBest(storage, mode, result)`.

- [ ] Write table-driven failing tests for accepted/rejected names, persistence after successful save, and ascending/descending local best.
- [ ] Run the focused tests and confirm failures are caused by missing modules.
- [ ] Implement the minimal shared rules and storage helpers.
- [ ] Run focused tests and confirm they pass.

### Task 2: Login-free shell and Result UI

**Files:**
- Modify: `src/app.js`
- Modify: `src/ui/header.js`
- Modify: `src/ui/rankings.js`
- Modify: `src/blocks/page.js`
- Modify: `src/blocks/services/api.js`
- Modify: `src/services/notice.js`
- Modify: `tests/ui.test.mjs`
- Modify: `tests/app.test.mjs`

**Interfaces:**
- Consumes: display-name/local-best helpers from Task 1.
- Produces: login-free Home/Header/Rankings and Result save/skip flow with `YOUR RUN` by returned record ID.

- [ ] Write failing behavior tests for navigation-only Header, disabled account notice, login-free result submission, DNF no-save, and escaped names.
- [ ] Run focused tests and confirm the old member UI causes failures.
- [ ] Remove active Firebase Auth/profile imports and identity branches, implement name save/skip/local best, and make leaderboard reads public.
- [ ] Run focused and gameplay regression tests.

### Task 3: Anonymous record schema and Worker submission

**Files:**
- Create: `worker/migrations/0003_anonymous_block_records.sql`
- Modify: `worker/src/blocks-records.js`
- Modify: `worker/src/blocks-route.js`
- Modify: `tests/blocks-records.test.mjs`

**Interfaces:**
- Produces: `submit(result)` returning `recordId`, top five, and `yourRun`; leaderboard projection returning `displayName` only.

- [ ] Write failing tests for no Firebase token, duplicate display names, invalid names, DNF rejection, one-shot tickets, compatibility rows, and out-of-top-five `yourRun`.
- [ ] Run the focused tests and confirm failures match the old UID/profile contract.
- [ ] Add a non-destructive migration and implement independent record inserts plus compatibility reads.
- [ ] Run focused tests and validate the migration locally.

### Task 4: Anonymous multiplayer session

**Files:**
- Create: `worker/src/anonymous-session.js`
- Modify: `worker/src/index.js`
- Modify: `worker/src/blocks-lobby.js`
- Modify: `worker/src/blocks-lobby-state.js`
- Modify: `src/blocks/multiplayer/client.js`
- Modify: `src/blocks/page.js`
- Modify: `tests/blocks-lobby.test.mjs`
- Create: `tests/anonymous-session.test.mjs`

**Interfaces:**
- Produces: `POST /v1/blocks/session` requiring Access Gate token and returning signed short-lived `{token, playerId}`; WebSocket first `AUTH` accepts `{token, displayName, action, roomCode}`.

- [ ] Write failing token tamper/expiry/name tests and login-free queue/private-room/reconnect behavior tests.
- [ ] Run focused tests and confirm Firebase-authenticated lobby fails the new contract.
- [ ] Implement signed sessions, private player IDs, session reconnect, and client name forms without changing match rules.
- [ ] Run multiplayer and protocol regression tests.

### Task 5: Cleanup, build, deploy, and smoke test

**Files:**
- Modify: `package.json`
- Modify: `firebase.json`
- Modify: `scripts/build.mjs`
- Modify: generated `public/app.js`, `public/blocks.js`, `public/blocks.css`

**Interfaces:**
- Consumes: all previous tasks.
- Produces: deployed login-free production site at existing URLs.

- [ ] Run the full unit suite, direct syntax checks, production build, and scan active bundles for Firebase Auth/member UI strings.
- [ ] Apply `0003` remotely and query schema/counts without deleting data.
- [ ] Deploy Worker and Firebase Hosting through existing targets.
- [ ] Smoke-test Access Gate, Home, Solo start, Result name form where reproducible, Rankings, 1v1 name form, and Private Room name form at 1280x800.
- [ ] Report two-context multiplayer limitations honestly if a second browser context is unavailable.
