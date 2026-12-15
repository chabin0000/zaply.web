# ZAPLY Anonymous Display Name Design

The user-approved source specification is `C:\Users\sol2508\.codex\attachments\595db458-2d23-4465-87df-42797befda7f\pasted-text.txt`.

ZAPLY keeps its referral-code Access Gate, Home, Rankings, Firebase Hosting, Worker, D1, Durable Object, and all BLOCKS gameplay. Firebase Authentication and the member profile flow leave the active user experience.

Solo runs continue to start with an Access Gate protected server ticket. A successful rankable result accepts a validated 3-16 character `displayName`; the Worker consumes the one-shot ticket and creates an independent record. Duplicate names are valid. Existing UID-backed records stay readable through a compatibility projection, while new records do not imply ownership. The browser stores only the last successful display name and local best values.

Online play uses a short-lived signed anonymous session issued only to a valid Access Gate session. The session token and display name are sent in the WebSocket's first `AUTH` message, never in the URL. Durable Object state uses the session's private player ID for routing and publishes only `displayName` plus match data. Same-seed gameplay, garbage, KO, rematch, private rooms, and the 15-second reconnect window remain unchanged.

The account launch notice is deactivated, Firebase Auth code is removed from the frontend bundle, and legacy profile data/API files are left intact but unreachable to avoid destructive deletion.
