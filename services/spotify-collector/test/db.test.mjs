import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openDb } from '../src/db.mjs'

const play = (ts, track, source = 'api', ms = 1000) => ({
  ts,
  track_uri: `spotify:track:${track}`,
  track,
  artist: 'A',
  album: null,
  ms_played: ms,
  duration_ms: ms,
  source,
})

test('insertPlays ignores duplicates and lastTs reads the newest row', () => {
  const db = openDb(':memory:')
  assert.equal(
    db.insertPlays([play('2026-01-01T00:00:00Z', 'a', 'archive')]),
    1,
  )
  assert.equal(
    db.insertPlays([
      play('2026-01-01T00:00:00.500Z', 'a'),
      play('2026-01-02T00:00:00.000Z', 'b'),
    ]),
    1,
  )
  assert.equal(db.lastTs(), '2026-01-02T00:00:00.000Z')
  assert.equal(db.lastTs('archive'), '2026-01-01T00:00:00Z')
  assert.equal(db.allEntries().length, 2)
  assert.deepEqual(
    db.counts().map((c) => [c.source, c.n]),
    [
      ['api', 1],
      ['archive', 1],
    ],
  )
  db.recordRun('collect', true, 1, 'x')
  assert.equal(db.lastRun('collect').inserted, 1)
  assert.equal(db.lastRun('publish'), null)
  db.close()
})

test('importPlays replaces the api twin of an archive row and keeps an api row without one', () => {
  const db = openDb(':memory:')
  const stored = () => db.allEntries().map((e) => [e.ts, e.track, e.ms_played])
  db.insertPlays([
    play('2026-01-01T00:00:10.400Z', 'same', 'api', 9000),
    play('2026-01-01T00:05:11.006Z', 'late', 'api', 9000),
    play('2026-01-01T00:09:59.900Z', 'early', 'api', 9000),
    play('2026-01-01T00:15:12.000Z', 'apart', 'api', 9000),
    play('2026-01-01T00:20:00.000Z', 'only-api', 'api', 9000),
    play('2026-01-01T00:25:00.000Z', 'other', 'api', 9000),
  ])
  const archive = [
    play('2026-01-01T00:00:10Z', 'same', 'archive', 4000),
    play('2026-01-01T00:05:10Z', 'late', 'archive', 4000),
    play('2026-01-01T00:10:00Z', 'early', 'archive', 4000),
    play('2026-01-01T00:15:10Z', 'apart', 'archive', 4000),
    play('2026-01-01T00:25:00Z', 'another', 'archive', 4000),
  ]
  assert.deepEqual(db.importPlays(archive), {
    inserted: 4,
    replaced: 1,
    removed: 2,
  })
  const expected = [
    ['2026-01-01T00:00:10Z', 'same', 4000],
    ['2026-01-01T00:05:10Z', 'late', 4000],
    ['2026-01-01T00:10:00Z', 'early', 4000],
    ['2026-01-01T00:15:10Z', 'apart', 4000],
    ['2026-01-01T00:15:12.000Z', 'apart', 9000],
    ['2026-01-01T00:20:00.000Z', 'only-api', 9000],
    ['2026-01-01T00:25:00.000Z', 'other', 9000],
    ['2026-01-01T00:25:00Z', 'another', 4000],
  ]
  assert.deepEqual(stored(), expected)
  assert.deepEqual(db.importPlays(archive), {
    inserted: 0,
    replaced: 0,
    removed: 0,
  })
  assert.deepEqual(stored(), expected)
  db.close()
})
