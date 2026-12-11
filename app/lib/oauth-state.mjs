import { createHash, timingSafeEqual } from 'node:crypto'

function digest(value) {
  return createHash('sha256').update(value).digest()
}

export function isValidOAuthState(state, secret) {
  if (!secret || !state) return false
  return timingSafeEqual(digest(state), digest(secret))
}

export function rejectUnlessState(searchParams, env = process.env) {
  if (isValidOAuthState(searchParams.get('state'), env.OAUTH_STATE_SECRET)) {
    return null
  }
  return new Response('Forbidden', { status: 403 })
}
