# ZAPLY Authentication and Rankings Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add optional Google membership, atomic ZAPLY nicknames, a public Rankings Hub, and a one-time launch notice without changing referral access or adding games.

**Architecture:** Bundle a modular Vanilla JS frontend with esbuild and Firebase Auth. Extend the existing Cloudflare Worker with Firebase-token verification and a D1-backed profile API whose normalized nickname column is unique. Keep routing and UI lightweight and desktop-first.

**Tech Stack:** Vanilla JavaScript, esbuild, Firebase Web Auth, Cloudflare Worker, Cloudflare D1, Node test runner, Firebase Hosting.

**Spec:** `docs/superpowers/specs/2026-08-21-zaply-auth-rankings-design.md`

## Global Constraints

- Keep the referral gate independent from Google membership.
- Never expose Google email, display name, photo, provider data, or UID in public UI/API responses.
- Support 1024×768, 1280×800, 1366×768, and 1440×900; add no mobile UI.
- Add no game, chat, matchmaking, score, MMR, or fake leaderboard implementation.
- Use TDD red-green-refactor for each behavior.

---

### Task 1: Build and Firebase Auth foundation

**Files:** Modify `package.json`, `scripts/build.mjs`, `public/index.html`; create `src/config/firebase.js`, `src/services/firebase-auth.js`, `tests/firebase-auth.test.mjs`.

**Interfaces:** Produces `observeAuth(callback)`, `signInWithGoogle()`, `signOutAccount()`, and `getIdToken(user)`.

- [ ] Write tests proving auth state maps only UID and never maps Google profile fields; run and observe the missing-module failure.
- [ ] Add Firebase/esbuild dependencies, Firebase Web App config, and the minimal adapter; run the focused test and full baseline tests.
- [ ] Update the build to bundle `src/app.js` into `public/app.js`; verify a production build.

### Task 2: Trusted nickname profile API

**Files:** Create `worker/migrations/0001_profiles.sql`, `worker/src/firebase-token.js`, `worker/src/profile.js`, `tests/nickname.test.mjs`, `tests/profile-api.test.mjs`; modify `worker/src/index.js`, `worker/wrangler.jsonc`.

**Interfaces:** Produces `normalizeNickname(value)`, `validateNickname(value)`, `verifyFirebaseToken(token, env)`, `GET /v1/profile`, and `POST /v1/profile`.

- [ ] Write literal validation/normalization cases and API tests for unauthorized, create, existing profile, case-insensitive duplicate, and privacy-safe response; run and observe missing exports.
- [ ] Implement authoritative server validation and D1 single-table uniqueness; run focused tests until green.
- [ ] Create and migrate the dedicated D1 database; configure the binding without placing secrets in source.

### Task 3: Frontend profile and header state

**Files:** Create `src/services/profile.js`, `src/ui/header.js`, `src/ui/nickname-setup.js`, `tests/header.test.mjs`, `tests/nickname-ui.test.mjs`; modify `src/app.js`, `public/index.html`, `public/styles.css`.

**Interfaces:** `loadProfile(idToken)`, `createProfile(idToken,nickname)`, `renderHeader(state)`, and nickname setup callbacks.

- [ ] Write failing tests for guest Sign in, member nickname display, hidden Google data, setup visibility, validation feedback, and sign-out preserving referral storage.
- [ ] Implement minimal header, Google popup entry, nickname setup card, profile calls, and account menu; run focused and regression tests.

### Task 4: Rankings Hub foundation

**Files:** Create `src/domain/rankings.js`, `src/ui/rankings.js`, `tests/rankings.test.mjs`; modify `src/app.js`, `public/styles.css`.

**Interfaces:** `RANKING_DEFINITIONS`, `getOverallAvailability(definitions)`, and `renderRankings({nickname})`.

- [ ] Write failing tests for empty registry, Overall disabled below two competitive games, guest access, signed-in no-record state, and absence of fake rows.
- [ ] Implement `/rankings` History API routing and the empty Rankings Hub; verify route behavior and existing Home navigation.

### Task 5: Versioned account-launch notice

**Files:** Create `src/services/notice.js`, `src/ui/account-notice.js`, `tests/notice.test.mjs`; modify `src/app.js`, `public/styles.css`.

**Interfaces:** `NOTICE_ID`, `shouldShowNotice(storage,id)`, `acknowledgeNotice(storage,id)`, and `renderAccountNotice()`.

- [ ] Write failing tests for Home-only display, one-time acknowledgement, new-version redisplay, exact future-feature disclaimer, button close, and Escape close.
- [ ] Implement the small modal after Home render; keep Gate and Rankings free of the notice and run tests.

### Task 6: Configuration, documentation, deployment, and E2E

**Files:** Modify `firebase.json`, `tests/app.test.mjs`; create `docs/AUTH_AND_RANKINGS.md`.

**Interfaces:** Production `https://zaplyhub.web.app`, Worker profile API, Firebase authorized domain/provider.

- [ ] Configure Firebase Web App and Google provider or report the exact Console-only step if the CLI cannot perform it.
- [ ] Run all unit tests, build, privacy scan, D1 migration verification, and 1024–1440px browser checks.
- [ ] Deploy Worker and Hosting, then verify Gate → Home → notice → Auth → nickname → Rankings → sign-out independence in production.
