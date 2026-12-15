// Lists the recordings the show may use: node tools/voice_index.mjs
import { createHash } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const root = new URL('..', import.meta.url).pathname, L = JSON.parse(execFileSync('node', [root + 'tools/lines.mjs'])), o = {}
for (const l of L) { const h = createHash('sha1').update(l).digest('hex').slice(0, 12); if (existsSync(`${root}show/assets/voice/${h}.mp3`)) o[l] = h }
writeFileSync(root + 'show/assets/voice/index.json', JSON.stringify(o)); console.log(Object.keys(o).length + ' of ' + L.length + ' lines recorded')
