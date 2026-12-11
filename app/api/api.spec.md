# API routes
Server routes that read tokens and snapshots, call upstreams, shape a payload, and set edge caching.

## entrances
- route GET /api/github-stats: the GitHub contribution and repository numbers, for any visitor
  handler: GET in github-stats/route.js
  trust: visitor
- route GET /api/obsidian-stats: the Obsidian task snapshot from Redis, for any visitor
  handler: GET in obsidian-stats/route.js
  trust: visitor
- route GET /api/spotify-callback: the Spotify OAuth code exchange that stores a refresh token in Redis, for any caller with a code
  handler: GET in spotify-callback/route.js
  trust: visitor
- route GET /api/spotify-live: the live Spotify minutes for the current year from Redis, for any visitor
  handler: GET in spotify-live/route.js
  trust: visitor
- route GET /api/spotify-now-playing: the track Spotify plays now, for any visitor
  handler: GET in spotify-now-playing/route.js
  trust: visitor
- route GET /api/spotify-recent: the recent Spotify plays, for any visitor
  handler: GET in spotify-recent/route.js
  trust: visitor
- route GET /api/spotify-stats: the Spotify history snapshot from Redis, for any visitor
  handler: GET in spotify-stats/route.js
  trust: visitor
- route GET /api/spotify-top: the top Spotify artists and tracks, for any visitor
  handler: GET in spotify-top/route.js
  trust: visitor
- route GET /api/strava-stats: the Strava snapshot for one period from Redis, for any visitor
  handler: GET in strava-stats/route.js
  trust: visitor
- route GET /api/trakt-callback: the Trakt OAuth code exchange that stores a refresh token in Redis, for any caller with a code
  handler: GET in trakt-callback/route.js
  trust: visitor
- route GET /api/trakt-stats: the Trakt watch numbers, for any visitor
  handler: GET in trakt-stats/route.js
  trust: visitor
- route GET /api/wakatime-stats: the WakaTime coding numbers, for any visitor
  handler: GET in wakatime-stats/route.js
  trust: visitor

## invariants
- oauth state gate: A callback stores a refresh token only when the state query parameter equals the server secret.
  over: no secret in the environment, no state, an empty state, a wrong state of the same and of another length, and the right state
  via: oauth state answers 403 unless the state matches the secret
  because: the callbacks are public GET routes and any account can authorize the public client id, so a callback without a secret check lets a stranger overwrite the stored refresh token with their own; a missing secret fails closed
  crossing: visitor -> redis
  refuted: isValidOAuthState answers true for any non-empty state and secret instead of comparing them -> the test oauth state answers 403 unless the state matches the secret went red (2026-12-10)
  entrances: route GET /api/spotify-callback, route GET /api/trakt-callback
  kinds: credential
  checklist: capability-authorization declared as oauth state gate
  checklist: revalidated-permission dismissed: the check runs on every request and keeps no session or cache
  checklist: message-authenticity declared as oauth state gate
  checklist: encrypted-storage dismissed: the check stores nothing, and the refresh token store is unchanged
  checklist: key-rotation-compatibility dismissed: the secret has one value and the owner changes it by setting the environment variable and building the next authorize URL with it
  checklist: separation-of-duties dismissed: one owner holds both the secret and the OAuth client
- state before exchange: Both callbacks check the state before any code exchange or Redis write.
  over: spotify-callback and trakt-callback, read as source; the test compares the position of the check with the first fetch and the first Redis write
  via: both callbacks check the state before any exchange or write
  because: a check that runs after the exchange would still let a stranger spend a code and write a token
  crossing: visitor -> upstream
  refuted: trakt-callback runs rejectUnlessState after the code exchange instead of before -> the test both callbacks check the state before any exchange or write went red (2026-12-10)
  entrances: none
  kinds: none
