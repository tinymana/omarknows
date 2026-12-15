// OMAR KNOWS voice service: says a line in Omar's real ElevenLabs voice, once, then keeps the recording.
// Secret needed: OMAR_ELEVENLABS_KEY. Optional: OMAR_VOICE_CAP (characters of new answers a day, default 8000), OMAR_VOICE_MODEL.
// It only says lines from the show's own script, or answers signed by omar-ask, so nobody can spend the credits on their own text.
const SITES = ['https://www.omarknows.live', 'https://omarknows.live', 'https://tinymana.github.io']
const KEY = Deno.env.get('OMAR_ELEVENLABS_KEY') ?? '', VOICE = 'loN5PkVWCwyxxoK4dfqD', MODEL = Deno.env.get('OMAR_VOICE_MODEL') ?? 'eleven_v4', CAP = Number(Deno.env.get('OMAR_VOICE_CAP') ?? 8000), SCRIPT_CAP = 40000
const URL_ = Deno.env.get('SUPABASE_URL')!, SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, AUTH = { apikey: SRK, Authorization: `Bearer ${SRK}` }
const SCRIPT = 'https://www.omarknows.live/show/assets/voice/index.json' // every scripted line -> its file name
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const mac = crypto.subtle.importKey('raw', new TextEncoder().encode(SRK), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
const sign = async (t: string) => hex(await crypto.subtle.sign('HMAC', await mac, new TextEncoder().encode('omar-line:' + t))).slice(0, 40)
let script: Record<string, string> | null = null, scriptAt = 0
async function scripted(t: string) {
  if (!script || Date.now() - scriptAt > 600_000) { const j = await fetch(SCRIPT).then((r) => r.ok ? r.json() : null).catch(() => null); if (j) { script = j; scriptAt = Date.now() } }
  return script && Object.hasOwn(script, t) ? script[t] : null
}
const add = (kind: string, amount: number, cap: number) => fetch(`${URL_}/rest/v1/rpc/omar_add`, { method: 'POST', headers: { ...AUTH, 'Content-Type': 'application/json' }, body: JSON.stringify({ kind_in: kind, amount, cap }) }).then((r) => r.ok ? r.json() : null).catch(() => null)
const recent = new Map<string, number[]>()

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '', cors = { 'Access-Control-Allow-Origin': SITES.includes(origin) ? origin : SITES[0], 'Access-Control-Allow-Headers': 'content-type', 'Vary': 'Origin' }
  const send = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
  const audio = (b: BodyInit | null, from: string) => new Response(b, { headers: { ...cors, 'Content-Type': 'audio/mpeg', 'Access-Control-Expose-Headers': 'x-omar', 'x-omar': from } })
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method === 'GET') return send({ omar: 'speaks', key: KEY !== '', model: MODEL, script: (await scripted('')) === null && script ? Object.keys(script).length : 0 })
  if (req.method !== 'POST' || !SITES.includes(origin)) return send({ error: 'not allowed' }, 403)
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim(), now = Date.now(), seen = (recent.get(ip) ?? []).filter((t) => now - t < 60_000)
  if (seen.length >= 60) return send({ error: 'slow down' }, 429)
  seen.push(now); if (recent.size > 5000) recent.clear(); recent.set(ip, seen)
  const b = await req.json().catch(() => ({})), text = typeof b?.text === 'string' ? b.text : '', sig = typeof b?.sig === 'string' ? b.sig : ''
  if (!text || text.length > 900) return send({ error: 'no line' }, 400)
  const name = await scripted(text), real = await sign(text)
  if (!name && sig !== real) return send({ error: 'not one of his lines' }, 403)
  const path = `omar-voice/${name ? 'script/' + name : 'answers/' + real}.mp3`
  const kept = await fetch(`${URL_}/storage/v1/object/${path}`, { headers: AUTH }).catch(() => null)
  if (kept?.ok) return audio(kept.body, 'kept')
  await kept?.body?.cancel()
  if (!KEY) return send({ error: 'no key yet' }, 503)
  const kind = name ? 'script' : 'voice', cap = name ? SCRIPT_CAP : CAP
  if (await add(kind, text.length, cap) !== true) return send({ error: 'resting' }, 429)
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_64`, { method: 'POST', headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ text, model_id: MODEL }) }).catch(() => null)
  if (!r?.ok) {
    const why = r ? (await r.text()).slice(0, 400) : 'no connection'; console.error('elevenlabs', r?.status, why); await add(kind, -text.length, cap)
    if (/voice_not_found/.test(why)) { // the key belongs to another workspace, or may not read voices: log what it can see
      const l = await fetch('https://api.elevenlabs.io/v2/voices?page_size=100', { headers: { 'xi-api-key': KEY } }).then(async (x) => x.ok ? (await x.json()).voices.filter((v: { category: string }) => v.category !== 'premade').map((v: { voice_id: string; name: string }) => v.voice_id + ' ' + v.name).join(', ') || 'none of its own' : x.status + ' ' + (await x.text()).slice(0, 300)).catch(String)
      console.error('voices this key sees:', l); return send({ error: 'voice not found for this key' }, 502)
    }
    return send({ error: /quota|credit|payment/i.test(why) ? 'out of credits' : r?.status === 401 ? 'key refused' : 'voice offline' }, 502)
  }
  const mp3 = await r.arrayBuffer(), keep = fetch(`${URL_}/storage/v1/object/${path}`, { method: 'POST', headers: { ...AUTH, 'Content-Type': 'audio/mpeg', 'x-upsert': 'true', 'cache-control': 'max-age=31536000' }, body: mp3 }).then(async (u) => { if (!u.ok) console.error('keep', u.status, (await u.text()).slice(0, 200)) }).catch((e) => console.error('keep', String(e)))
  // deno-lint-ignore no-explicit-any
  ;(globalThis as any).EdgeRuntime?.waitUntil ? (globalThis as any).EdgeRuntime.waitUntil(keep) : await keep
  return audio(mp3, 'new')
})
