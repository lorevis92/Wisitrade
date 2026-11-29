// Tutte le prove (npm test): ogni file tests/*.test.mjs in un processo a sé; si ferma con errore se una fallisce.
import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const dir = new URL('.', import.meta.url)
const files = readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort()
let bad = 0
for (const f of files) {
  const r = spawnSync(process.execPath, [new URL(f, dir).pathname.replace(/^\/([A-Za-z]:)/, '$1')], { encoding: 'utf8' })
  const ok = r.status === 0
  if (!ok) bad++
  console.log(`${ok ? 'OK    ' : 'ERRORE'} ${f}`)
  if (!ok) console.log((r.stdout + r.stderr).split('\n').filter(l => !l.startsWith('OK')).slice(-12).join('\n'))
}
console.log(`\n${files.length - bad} file di prove superati${bad ? `, ${bad} falliti` : ''}`)
process.exit(bad ? 1 : 0)
