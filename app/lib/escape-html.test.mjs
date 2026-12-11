import { test } from 'node:test'
import assert from 'node:assert/strict'
import { escapeHtml } from './escape-html.mjs'

test('escapeHtml escapes markup characters and leaves plain text', () => {
  assert.equal(
    escapeHtml(`<script>alert("x") & 'y'</script>`),
    '&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;',
  )
  assert.equal(escapeHtml('read,activity:read_all'), 'read,activity:read_all')
  assert.equal(escapeHtml(404), '404')
})
