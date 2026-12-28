const TIMEOUT_MS = 10_000
const FAILURES_BEFORE_ALERT = 2

export function createNotifier({
  webhookUrl,
  fetchImpl = fetch,
  log = console,
}) {
  let alerted = false
  let failures = 0
  if (!webhookUrl) log.error('alerts are off: ALERT_WEBHOOK_URL is not set')

  async function post(title, message, level) {
    if (!webhookUrl) return false
    try {
      const res = await fetchImpl(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, message, level }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!res.ok) log.error(`alert rejected: HTTP ${res.status}`)
      return res.ok
    } catch (err) {
      log.error(`alert not sent: ${err.cause?.code || err.name}`)
      return false
    }
  }

  return {
    async failure(kind, message) {
      log.error(`${kind} failed: ${message}`)
      failures += 1
      if (alerted || failures < FAILURES_BEFORE_ALERT) return
      alerted = await post(
        `spotify-collector: ${kind} failed`,
        'Check the collector log.',
        'active',
      )
    },
    async success(kind) {
      failures = 0
      if (!alerted) return
      const sent = await post(
        `spotify-collector: ${kind} recovered`,
        'The job ran clean.',
        'passive',
      )
      alerted = !sent
    },
  }
}
