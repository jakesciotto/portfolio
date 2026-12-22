import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fromArchive } from './plays.mjs'

export async function importArchive({ db, folder, log = console }) {
  const files = (await readdir(folder))
    .filter(
      (f) => f.startsWith('Streaming_History_Audio_') && f.endsWith('.json'),
    )
    .sort()
  if (!files.length)
    throw new Error(`No Streaming_History_Audio_*.json files in ${folder}`)

  let read = 0
  const totals = { inserted: 0, replaced: 0, removed: 0 }
  for (const file of files) {
    const entries = JSON.parse(await readFile(join(folder, file), 'utf8'))
    const plays = entries.filter((e) => e.ts).map(fromArchive)
    const result = db.importPlays(plays)
    read += entries.length
    for (const field of Object.keys(totals)) totals[field] += result[field]
    log.log(
      `  ${file}: ${entries.length} read, ${result.inserted} new, ${result.replaced} replaced, ${result.removed} removed`,
    )
  }
  db.recordRun(
    'import',
    true,
    totals.inserted,
    `read ${read} from ${files.length} files, replaced ${totals.replaced} and removed ${totals.removed} api rows`,
  )
  log.log(
    `import: ${read} read, ${totals.inserted} new, ${totals.replaced} api rows replaced, ${totals.removed} api rows removed`,
  )
  return { read, ...totals }
}
