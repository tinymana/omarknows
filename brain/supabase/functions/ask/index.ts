// Omar's answer service. Secrets: ANTHROPIC_API_KEY (needed), OMAR_DAILY_CAP (optional, default 1500 answers a day).
import { PERSONA } from './persona.ts'
const SITES = ['https://www.omarknows.live', 'https://omarknows.live', 'https://tinymana.github.io']
const CAP = Number(Deno.env.get('OMAR_DAILY_CAP') ?? 1500), recent = new Map<string, number[]>()
const clean = (s: unknown, n: number) => String(s ?? '').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '', cors = { 'Access-Control-Allow-Origin': SITES.includes(origin) ? origin : SITES[0], 'Access-Control-Allow-Headers': 'content-type, authorization, apikey', 'Vary': 'Origin' }
  const send = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST' || !SITES.includes(origin)) return send({ error: 'not allowed' }, 403)
  // 8 questions a minute per visitor
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0], now = Date.now(), seen = (recent.get(ip) ?? []).filter((t) => now - t < 60_000)
  if (seen.length >= 8) return send({ text: '[sigh] Slow down. I know everything, but I only have one mouth.' })
  seen.push(now); recent.set(ip, seen); if (recent.size > 5000) recent.clear()
  const b = await req.json().catch(() => ({})), q = clean(b.q, 240); if (!q) return send({ error: 'no question' }, 400)
  const ok = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/omar_bump`, { method: 'POST', headers: { apikey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ cap: CAP }) }).then((r) => r.json()).catch(() => false)
  if (ok !== true) return send({ error: 'resting' }, 429)
  const past = (Array.isArray(b.history) ? b.history : []).slice(-4).flatMap((h: { q: string; a: string }) => [{ role: 'user', content: clean(h?.q, 240) || '...' }, { role: 'assistant', content: clean(h?.a, 600) || '...' }])
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY') ?? '', 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 220, system: PERSONA + '\n\n' + clean(b.lesson, 400), messages: [...past, { role: 'user', content: q }] })
  })
  if (!r.ok) { console.error(r.status, await r.text()); return send({ error: 'brain offline' }, 502) }
  const j = await r.json(); return send({ text: (j.content ?? []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join(' ') })
})
