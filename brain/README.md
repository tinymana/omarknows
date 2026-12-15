# Omar's brain

Without this, Omar answers from the course, 170 capitals, arithmetic and about 50 topics. With it, he answers anything.

1. Pick a Supabase project and link it: `supabase link --project-ref YOUR_REF` (run in this folder).
2. `supabase db push` creates the daily counter.
3. In the Supabase dashboard, under **Edge Functions > Secrets**, add `ANTHROPIC_API_KEY`. `OMAR_DAILY_CAP` is optional (1500 answers a day).
4. `supabase functions deploy ask --no-verify-jwt`
5. Put the function's address in `show/config.js` as `api`.

Limits: 8 questions a minute per visitor, a daily cap, and only Omar's own site may call it. Change his personality in `persona.txt`, then run `node tools/persona.mjs` and deploy again.
