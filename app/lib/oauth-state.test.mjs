import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { rejectUnlessState } from './oauth-state.mjs'

const params = (query) => new URL(`https://x.test/cb?${query}`).searchParams

test('oauth state answers 403 unless the state matches the secret', () => {
  const env = { OAUTH_STATE_SECRET: 'secret-value' }
  assert.equal(rejectUnlessState(params('state=secret-value'), {}).status, 403)
  assert.equal(
    rejectUnlessState(params('state=x'), { OAUTH_STATE_SECRET: '' }).status,
    403,
  )
  assert.equal(
    rejectUnlessState(params('state='), { OAUTH_STATE_SECRET: '' }).status,
    403,
  )
  assert.equal(rejectUnlessState(params('code=c'), env).status, 403)
  for (const state of ['wrong', 'secret-valuf', 'secret-value-longer', 's']) {
    assert.equal(rejectUnlessState(params(`state=${state}`), env).status, 403)
  }
  assert.equal(
    rejectUnlessState(params('code=c&state=secret-value'), env),
    null,
  )
})

test('both callbacks check the state before any exchange or write', () => {
  for (const route of ['spotify-callback', 'trakt-callback']) {
    const source = readFileSync(
      new URL(`../api/${route}/route.js`, import.meta.url),
      'utf8',
    )
    const guard = source.indexOf('rejectUnlessState(')
    assert.ok(guard > -1)
    assert.ok(guard < source.indexOf('fetch('))
    assert.ok(guard < source.indexOf('redis.set('))
  }
})
