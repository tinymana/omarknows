// Copies brain/persona.txt into the answer service.
import { readFileSync, writeFileSync } from 'node:fs'
const at = (p) => new URL('../brain/' + p, import.meta.url)
writeFileSync(at('supabase/functions/omar-ask/persona.ts'), '// Copy of ../../../persona.txt. Change that file, then run: node tools/persona.mjs\nexport const PERSONA = ' + JSON.stringify(readFileSync(at('persona.txt'), 'utf8')) + '\n')
