# ZAPLY Authentication and Rankings Foundation Design

## Scope

ZAPLY keeps the existing referral-code gate and desktop visual system. This phase adds optional Google membership, a public ZAPLY nickname, a rankings hub with empty states, and one versioned account-launch notice. It does not add games, matchmaking, chat, scores, MMR, or leaderboard data.

## Existing system

The site is a framework-free HTML/CSS/JavaScript application hosted at `https://zaplyhub.web.app`. The referral gate exchanges a code with `zaply-access` Cloudflare Worker and stores a signed access token locally. The Firebase project is the independent `zaply-game-hub-2026` project. It currently has no Web App, Firebase Authentication configuration, Firestore database, or Firestore data. The Worker currently has no database binding.

## Architecture decision

Firebase Authentication supplies Google sign-in and a stable Firebase UID. Google email, display name, photo, and provider metadata remain inside Firebase Authentication and never enter the public profile store or rendered public UI.

The existing Worker becomes the trusted profile boundary. It verifies Firebase ID tokens with Google's Secure Token public keys, normalizes and validates nicknames, and stores only `uid`, `nickname`, `nickname_normalized`, and timestamps in a dedicated Cloudflare D1 database. D1's unique constraint on `nickname_normalized` makes concurrent case-insensitive reservations atomic. This avoids insecure client-only uniqueness and avoids Firebase Functions, which require Blaze on this project. Firestore stays disabled, so no Firestore rules are introduced.

## Frontend boundaries

- `src/services/access.js`: referral token exchange and validation only.
- `src/services/firebase-auth.js`: Firebase initialization, auth observation, popup sign-in, sign-out, and ID token retrieval.
- `src/services/profile.js`: trusted Worker profile reads and nickname creation.
- `src/services/notice.js`: versioned, non-sensitive local acknowledgement state.
- `src/domain/nickname.js`: shared client-side feedback rules; the Worker repeats authoritative validation.
- `src/domain/rankings.js`: ranking definition contract and availability derivation. It contains no production ranking entries.
- `src/ui/*`: header, nickname setup, account notice, home, and rankings rendering.
- `src/app.js`: route and state orchestration only.

The build uses esbuild to bundle Firebase's modular Web SDK into a local production asset. The app uses History API routes; Firebase Hosting continues rewriting all paths to `index.html`.

## User flows

Referral access and Google membership are independent. A valid referral token reveals the app. Guests see `Sign in`, can open `/rankings`, and retain local access after signing out. Google sign-in observes Firebase state; users without a profile must choose a nickname before the account identity appears in the header. Existing profiles skip setup. The header shows only the ZAPLY nickname and a minimal sign-out menu.

The versioned notice `account-launch-2026-08` appears only after Home is rendered and referral access is valid. It closes with `확인` or Escape and is not shown again in the same browser after acknowledgement.

## Rankings foundation

`/rankings` is public. It renders Overall / ZAP Score as unavailable until at least two rank-enabled games exist, renders no fake leaderboard rows, and shows a signed-in user's no-record state without exposing UID or Google data. `RankingDefinition` supports future `gameId`, `metric`, and sort direction registration, but the production registry is empty.

## Security

The Worker accepts profile operations only with a valid Firebase ID token whose issuer and audience match `zaply-game-hub-2026`. Nickname normalization and validation happen server-side. D1 uniqueness is authoritative. CORS permits only `https://zaplyhub.web.app` and local development. Public profile responses contain nickname only; authentication metadata is never returned. Referral and Firebase tokens use separate storage keys and logout clears only Firebase state.

## Verification

Unit tests cover nickname boundaries, normalization, atomic duplicate handling, Firebase token claims, notice versioning, ranking availability, privacy-safe header rendering, routes, and referral regression. Production checks cover build output, 1024–1440px layouts, gate independence, Auth configuration, D1 migration, Worker API behavior, Hosting deployment, and Google OAuth to the extent allowed by the configured provider and available test account.
