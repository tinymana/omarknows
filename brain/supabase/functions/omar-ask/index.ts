// OMAR KNOWS answer service. Secret needed: OMAR_ANTHROPIC_KEY. Optional: OMAR_DAILY_CAP (answers a day, default 500), OMAR_RIFF_CAP (new stream bits a day, default 200).
import { PERSONA } from './persona.ts'
const SITES = ['https://www.omarknows.live', 'https://omarknows.live', 'https://tinymana.github.io', 'http://127.0.0.1:8006', 'http://localhost:8006']
const KEY = Deno.env.get('OMAR_ANTHROPIC_KEY') ?? '', CAP = { ask: Number(Deno.env.get('OMAR_DAILY_CAP') ?? 500), riff: Number(Deno.env.get('OMAR_RIFF_CAP') ?? 200) }
const URL_ = Deno.env.get('SUPABASE_URL')!, SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const recent = new Map<string, number[]>()
const clean = (s: unknown, n: number) => String(s ?? '').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
const bump = (kind: 'ask' | 'riff', cap: number) => fetch(`${URL_}/rest/v1/rpc/omar_bump`, { method: 'POST', headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ kind_in: kind, cap }) }).then((r) => r.ok ? r.json() : null).catch(() => null)
// What Omar talks about on the stream between lessons. Chosen here, so visitors cannot make him talk about anything they like for free.
const RIFFS = [
  "Go deeper on one point from today's lesson: one common mistake, why it happens, and the fix.",
  "Give a tiny drill a viewer can do in five minutes for today's lesson, and describe what doing it badly looks like.",
  "Correct a popular myth about shooter games that is genuinely a myth.",
  'Share one surprising, well established fact about science and relate it, badly but proudly, to Call of Duty.',
  'Share one surprising, well established fact about history and relate it to teamwork.',
  'Share one surprising, well established fact about animals and compare it to a type of player.',
  'Explain where a common English word or phrase comes from, only if its origin is well documented. Be smug about it.',
  "Describe an imaginary student who ignored today's lesson. Invent no real people.",
  'Talk about soup, coffee or your desk for a moment as if it were an important lecture, then land one real gaming tip.',
  'Explain one piece of basic mathematics behind shooter games, such as ratios, angles or reaction time. Keep the numbers right.',
  'Teach viewers one good habit for playing calmly or looking after their hands, eyes and sleep. General advice only.',
  'Set the chat a fair trivia question with one clear, well known answer. Pause for effect, then give the answer.'
]

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '', cors = { 'Access-Control-Allow-Origin': SITES.includes(origin) ? origin : SITES[0], 'Access-Control-Allow-Headers': 'content-type, authorization, apikey', 'Vary': 'Origin' }
  const send = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method === 'GET') { // health: is the key in, does the counter answer
    const db = await fetch(`${URL_}/rest/v1/omar_usage?select=n&limit=1`, { headers: { apikey: SRK, Authorization: `Bearer ${SRK}` } }).then((r) => r.ok).catch(() => false)
    return send({ omar: 'knows', key: KEY !== '', counter: db })
  }
  if (req.method !== 'POST' || !SITES.includes(origin)) return send({ error: 'not allowed' }, 403)
  if (!KEY) return send({ error: 'no key yet' }, 503)
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim(), now = Date.now(), seen = (recent.get(ip) ?? []).filter((t) => now - t < 60_000)
  if (seen.length >= 8) return send({ text: '[sigh] Slow down. I know everything, but I only have one mouth.' })
  seen.push(now); if (recent.size > 5000) recent.clear(); recent.set(ip, seen)
  const b = await req.json().catch(() => ({})), riff = b.kind === 'riff', q = clean(b.q, 240)
  if (!riff && !q) return send({ error: 'no question' }, 400)
  if (await bump(riff ? 'riff' : 'ask', riff ? CAP.riff : CAP.ask) !== true) return send({ error: 'resting' }, 429)
  const past = riff ? [] : (Array.isArray(b.history) ? b.history : []).slice(-4).flatMap((h: { q: string; a: string }) => [{ role: 'user', content: clean(h?.q, 240) || '...' }, { role: 'assistant', content: clean(h?.a, 600) || '...' }])
  const ask = riff ? `Nobody has asked anything. You are filling time on your live stream between lessons. ${RIFFS[Math.floor(Math.random() * RIFFS.length)]} Speak 5 to 8 short sentences, 110 words at most. Start with a mood tag and change mood at least twice.` : q
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: riff ? 420 : 260, thinking: { type: 'disabled' }, system: PERSONA + '\n\n' + clean(b.lesson, 400), messages: [...past, { role: 'user', content: ask }] })
  }).catch(() => null)
  if (!r?.ok) { console.error('claude', r?.status, r && (await r.text()).slice(0, 300)); return send({ error: 'brain offline' }, 502) }
  const j = await r.json(), text = (j.content ?? []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join(' ').trim()
  return text ? send({ text }) : send({ error: 'no answer' }, 502)
})
