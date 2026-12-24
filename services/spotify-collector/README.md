# spotify-collector

Keeps the Spotify listening history behind jakesciotto.com current. Spotify's Web API
exposes only the last 50 plays, so this service polls that endpoint on a schedule, stores
every play in SQLite, and publishes the same five Redis keys the site reads.

## Data flow

1. `collect` runs every `COLLECT_INTERVAL_MINUTES`. It calls `GET /me/player/recently-played`
   with `after=` set to the newest stored play and appends the new plays.
2. `publish` runs after any collect that inserted plays. It aggregates every stored play and
   writes `spotify:overview`, `spotify:top_artists`, `spotify:top_tracks`,
   `spotify:yearly_hours` and `spotify:fun_facts` to Upstash.
3. `import <folder>` loads a Spotify extended streaming history export
   (`Streaming_History_Audio_*.json`) into the same table. Run `publish` after it.

Plays dedupe on the second-truncated timestamp plus the track URI, so the archive tail and the
collected head merge into one row per play. The API carries no `ms_played`; the collector uses
the gap to the previous play, capped at the track duration, so a skip counts as its real length.
That length is an estimate, so an import replaces it with the measured length from the archive. The
two sources can disagree by one second, so an import also removes an API row for the same track one
second before or after an archive row. An API row with no archive twin stays: the archive omits some
plays, and the importer does not read the video history files.
The API omits podcasts and plays under 30 seconds.

The refresh token comes from Redis (`spotify_live_refresh_token`), the same key the site
uses, with `SPOTIFY_LIVE_REFRESH_TOKEN` as a fallback.

`NTFY_TOPIC` is optional. It names a public ntfy.sh topic that gets the failure and recovery
alerts. A failure alert carries a fixed message and no error text; the detail stays in the collector log.

## Run on vinelab

```sh
cd ~/github/portfolio/services/spotify-collector
cp .env.example .env   # fill in the values
docker compose up -d --build
docker compose exec -T spotify-collector node src/cli.mjs status
```

Request the extended streaming history from Spotify. The smaller account data export
(`StreamingHistory_music_*.json`) has no track URI and no seconds, and the importer refuses it.

Import an archive: copy the unzipped folder into `./data/archive`, then stop the service
first. While `serve` runs, its collect holds the SQLite lock, the import aborts part way with
`database is locked`, and the next publish writes stats from the partial archive.

```sh
docker compose stop
docker compose run --rm -T spotify-collector node src/cli.mjs import /data/archive
docker compose run --rm -T spotify-collector node src/cli.mjs publish
docker compose start
```

The SQLite file lives at `./data/plays.db` in WAL mode. Back it up by stopping the container
and copying all three `plays.db*` files.

## Test

```sh
node --test "test/**/*.test.mjs"
```

No dependencies. Node 24 in the container, Node 22.13 or newer locally, for `node:sqlite`.
