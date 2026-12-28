# Design

The visual design record is the "Design record" section of `CLAUDE.md`. This file keeps the reasoning behind the rules in the coherence specs.

## Rationale by component

The coherence 0.37 specs carried this prose in a `## why` section. Coherence 1.x keeps rationale on the invariant as a `because:` line, so the longer account lives here.

### jakesciotto.com

The site exists to lead with the number that surprises. Every data tile shows a live or snapshot figure first and says when the data is stale. A tile with no number is a broken tile, so every tile renders a skeleton until data arrives and keeps stale cached data over an empty response.

One theme only: neon on glass black, dark, no glow, no light mode. Each tile owns one of six hues. Only numbers and identity marks wear colour. Restyle decisions go through an HTML mockup before code.

Logic and rendering are split on purpose. Anything worth a test is a pure `.mjs` module under `app/lib` with fixture tests, and the `.jsx` tile stays a thin renderer. Fixtures use invented values shaped like the live payloads and never a real credential or a real third-party id.

`next.config.js` sets four response headers on every route: `nosniff`, a `strict-origin-when-cross-origin` referrer policy, `X-Frame-Options: DENY` and a CSP that holds only `frame-ancestors 'none'`. The site has no iframe and no route meant to be framed. A full CSP is not set, because it cannot be tested without a browser run of every tile.

Visitor requests are served from the edge or Redis where possible. Routes call upstreams only on an edge miss. Every data route sets `Cache-Control` with `s-maxage` on a good payload, so the Vercel edge serves repeat visitors. The two OAuth callbacks (`spotify-callback`, `trakt-callback`) are exempt: they answer HTML or an error and set no `Cache-Control`. Snapshots feed the expensive tiles from Redis. The client hook caches in localStorage and polls only while the tab is visible. Most routes send an empty or failed payload as `no-store`, so the edge never caches a bad response. Five routes have a failure path that sets neither `no-store` nor `s-maxage`: the catch paths of `wakatime-stats` (and its missing-token path), `trakt-stats`, `github-stats`, `spotify-recent` and `spotify-top`. The last three answer a 500.

The 0.37 spec also checked that `app/global.css`, `next.config.js` and `app/posthog.js` exist. Coherence 1.x has no existence check, so those three checks are dropped.

The integration branch is `staging`. Releases carry semantic version tags. Secrets never enter git, fixtures, or `public/`.

`pnpm-workspace.yaml` ignores GHSA-hp3w-g68c-fv3c in the audit. sprintf-js has no patched release, and argparse loads it only from the js-yaml CLI, which nothing runs.

### API routes

Every route follows one pattern: an in-memory token cache with a sixty second buffer plus Redis for refresh-token rotation, parallel upstream calls where a route has more than one, a pure mapper from `app/lib`, JSON with null fallbacks, and a `Cache-Control` header with `s-maxage` and `stale-while-revalidate`. A failed or empty payload goes out `no-store` on most routes, because the edge would otherwise serve the failure for the full TTL. The exceptions are listed under jakesciotto.com.

Server analytics go through `captureServer` in `app/posthog.js`, which flushes in `after()` so the request path never waits on PostHog. One page load emits about a dozen `*_fetched` events with no human involved. That asymmetry is by design.

Snapshot routes (Strava, Obsidian, Spotify history) only read Redis. Local importers write the snapshots. A route never pages an expensive upstream on a visitor's request.

The home page and the GitHub and WakaTime routes read one Next data cache entry per upstream request. `loadGithubStats` and `loadWakaStats` call `fetch` with `next: { revalidate: 300 }`, and Next keys that entry on the URL and the request options. Before 2026-11-05 `tile-data.js` wrapped every loader in one `unstable_cache`. Next treats every `fetch` inside `unstable_cache` as `force-no-store`, so the page fetched the upstream live, and only a browser call refreshed the entry that the route read. Crawlers regenerate the page about every 30 minutes, so the route answer was 30 hours old while the page was current. A page regeneration now waits for a fresh answer when the entry is stale, and it writes that answer to the entry that the route reads.

`unstable_cache` cannot share an entry between the page and a route. Next builds its key from `cb.toString()`, and the page bundle and the route bundle minify the same function with different names. A first fix on 2026-11-05 used one `unstable_cache` per source, and the staging deploy showed two entries with two upstream fetches. The three Redis loaders keep an `unstable_cache` of their own in `tile-data.js`, because the Upstash client fetches with `cache: 'no-store'` and an uncached Redis read would make the page dynamic. Only the page reads those entries, and the Redis routes read Redis live.

The data cache stores only a status 200 answer. WakaTime answers 202 while it computes a range, so the next call asks WakaTime again for that part, and the other parts stay cached.

Every seeded payload carries `fetchedAt`, the time of the upstream answer. `responseTime` reads it from the upstream `Date` header, because the data cache keeps the upstream headers and a cached answer then keeps its true age. A payload with several upstream parts takes the oldest one. The Redis loaders take the read time.

Never refresh a production OAuth token from a local probe. Trakt and Spotify rotate the refresh token and the route persists it in Redis, so a local refresh invalidates production.

The Spotify and Trakt callbacks answer 403 unless the `state` query parameter equals `OAUTH_STATE_SECRET`, and they check it before any code exchange or Redis write. A missing variable, a missing state or a mismatch fails closed. No route starts a flow, so the owner builds the authorize URL by hand and adds `state=<the secret>` to it:

- Spotify: `https://accounts.spotify.com/authorize?client_id=<id>&response_type=code&redirect_uri=<callback>&scope=<scopes>&state=<OAUTH_STATE_SECRET>`
- Trakt: `https://trakt.tv/oauth/authorize?response_type=code&client_id=<id>&redirect_uri=<callback>&state=<OAUTH_STATE_SECRET>`

The provider returns `state` unchanged on the redirect, and the callback compares it. Set `OAUTH_STATE_SECRET` in the Vercel project for every environment that serves a callback, and use a long random value. Without it a callback cannot store a token.

The 0.37 spec checked that the six data routes (`github-stats`, `spotify-stats`, `wakatime-stats`, `trakt-stats`, `strava-stats`, `obsidian-stats`) exist. That check is dropped.

The routes have no unit tests. Their spec declares the entrances and no invariant. The verification is the manual curl check in the testing section of `CLAUDE.md`.

### Tiles and chart primitives

A tile renders. It does not compute. Every number a tile shows comes from a pure module under `app/lib` or from the route payload, so a tile has no logic worth a test and the tests live next to the math.

One theme. Each tile owns one of six hues through `--tile-accent`, and only the numbers and the identity marks wear it. No text-shadow, no box-shadow, no glow, no light mode.

Charts are hand-built: div columns and a heatmap grid. No chart library. `Columns` fills 0.8 of each column, captions the peak or the last column, and dims a partial bar.

The GitHub heatmap shows 17 weeks, because that count fits the current tile width. Change `HEATMAP_WEEKS` when the layout changes.

The `.ticker` strip has `width: 0` and a percentage `min-width`. The strip fills the tile, but it adds no intrinsic width, so it cannot stretch the grid tracks.

Every tile starts at `opacity: 0` and the bento grid reveals it through a GSAP ScrollTrigger batch. Reduce-motion must still show every tile.

The obsidian cell is a KPI row of seven cards, not a tile.

The 0.37 spec checked that `tile.jsx`, `bento-grid.jsx`, `ui/columns.jsx`, `ui/badge.jsx` and `ui/period-pills.jsx` exist, and that `bento-grid.jsx` imports `gsap`. Coherence 1.x has no existence or import check, so these six checks are dropped. Nothing now fails if the GSAP reveal is removed.

### View math

The Spotify tile merges a live counter into a snapshot. The merge never lowers a stored value, because the snapshot is the archive and the live key is an estimate that runs about two percent low. A merge that could lower a value would make the headline flicker between refreshes.

A zero bar keeps a visible stub, because a bar that disappears at zero reads as missing data, and the tile must tell a zero from a gap.

`useCachedFetch` takes a number from three places: the page seed, the localStorage entry and the network answer. Each place can hold a different snapshot age, because the page, the edge and the browser each cache on their own schedule. Every value passes through `newerEntry`, which keeps a dated snapshot over an older or undated one. An undated answer loses because a route sends its empty fallback without `fetchedAt`, and the tile must keep stale data over an empty response. A client-only tile has no dated value, so it takes every answer, as before. When the network answers an older snapshot, the hook writes the shown snapshot back with a new check time, so the tile does not refetch on every focus.

Every mapper answers a null or empty view for a missing source. The Trakt and WakaTime routes call upstreams in parallel and any one of them can fail. The Spotify stats route reads five Redis snapshot keys and answers an overview of null on a missing key or a Redis failure. The tile shows a skeleton or stale cache on null. A thrown error would blank the tile.

Share calculations never divide by a zero total, because the Obsidian KPI row and the percentage helpers run on days when the active count is zero, and NaN in a badge is the visible symptom.

Every data tile headline has one size, because the headline is the number that surprises, and five sizes made neighbouring tiles compete. The size lives in `HEADLINE` in accents.mjs; a tile never sets its own.

The Strava tile lists every workout type, because a folded "Other" row hid ten types and 141 activities.

The Spotify access token is refreshed in one place, `getAccessToken`, which caches the access token and writes a rotated refresh token back to Redis.

### Strava importer

`scripts/import-strava-data.mjs` writes the `strava:stats:<period>` keys that `/api/strava-stats` reads. With no argument it pages the Strava API, which is the mode launchd uses. With a path argument it reads a JSON array of activities instead, as a manual fallback. Both inputs pass through `mapApiActivity` or arrive in the same shape, so `classify` and `aggregate` see one schema. The script needs `KV_REST_API_URL` and `KV_REST_API_TOKEN`.

Strava rotates the refresh token. The importer reads `strava:refresh_token` from Redis before `STRAVA_REFRESH_TOKEN`, and writes the rotated token back to Redis.

The activity list needs the `activity:read_all` scope. `node scripts/strava-reauth.mjs` runs the OAuth code flow on a local listener at port 8723. It stores the new refresh token in Redis and in `.env.local`. If the authorize page rejects the redirect, add `localhost` to the Authorization Callback Domain at `strava.com/settings/api`.

`classify` applies three rule sets in order:

1. The martial-arts rules run first for every sport type. The earliest keyword in the name wins, and a tie goes to BJJ.
2. A generic `Workout` with gym words in its name (open mat, rolling, drilling, class, coach) counts as BJJ. The rule skips other types, so a Run named "5K before coaching" stays a Run. "mt" and "sparring" mean Muay Thai only on a `Workout`, because "mt" is also a mountain abbreviation.
3. Strava puts types outside its enum, such as Garmin strength or yoga, into `Workout`. The keyword table infers a finer label from the name.

### Obsidian importer

`scripts/import-obsidian-data.mjs` writes the `obsidian:stats` key that `/api/obsidian-stats` reads. It reads the vault at `OBSIDIAN_VAULT_PATH`, which defaults to `~/github/obsidian`, and needs `KV_REST_API_URL` and `KV_REST_API_TOKEN`.

A line is a task only when it is a checkbox and carries a `[tier:: ...]` field. A task is active when its marker is not `x`, `X` or `-`. The importer reads only `areas/**` and `projects/**`. It skips lines inside fenced code blocks, so Dataview query examples do not count.

launchd runs `scripts/refresh-tiles.sh` every day at 07:00 through `com.jakesciotto.portfolio-tiles.plist`. The script refreshes the Obsidian and Strava snapshots.

### Spotify collector

Spotify's recently-played endpoint holds fifty plays and the archive export arrives months later, so the same play reaches the database from both. A play is stored once: the dedupe key is the timestamp truncated to the second plus the track URI, which both sources share. That keeps the yearly hours honest.

Stats publish only after the archive is loaded. Fifty live plays cannot describe a year, and a publish from a fresh database would replace the real yearly hours on the site with near zero. `publish --force` is the deliberate override.

The live key counts only the current year in the process time zone, which the collector env sets to America/New_York. The site shows the current year as a growing column and the archive buckets use the same local year. A UTC bucket disagreed with the counter by about three hours.

The 0.37 spec named the America/New_York rule. The 1.x spec drops it. The test uses mid-February and mid-September dates in the runner's zone, so neither the zone rule nor the year boundary has an oracle.

Two failed runs in a row notify once until recovery. One failed run posts nothing, because most network drops clear before the next run. The alert goes out once, because the loop runs every fifteen minutes and a repeated alert for one outage is noise that trains the reader to ignore the real one. The alert goes to a Home Assistant webhook on the local network, not to a public ntfy topic. The notifier marks an alert as sent only after Home Assistant answers with success, so a Home Assistant restart cannot swallow the one alert of an outage.
