# Omar's brain

With it, Omar answers anything. Without it, he still has the course, 170 capitals, arithmetic and about 60 topics.

It runs as the function `omar-ask` in the **aim-tv** Supabase project (shared, so it costs nothing extra). It only uses one small table, `omar_usage`.

**Switch it on:** Supabase > aim-tv > Edge Functions > Secrets > add `OMAR_ANTHROPIC_KEY` with a key from platform.claude.com.
**Check it:** open https://mpdesdsdzgtofslbrdgy.supabase.co/functions/v1/omar-ask and look for `"key":true`.

Limits: 500 answers and 200 stream bits a day (change with the secrets `OMAR_DAILY_CAP` and `OMAR_RIFF_CAP`), 8 questions a minute per visitor.

Change his personality in `persona.txt`, run `node tools/persona.mjs`, then deploy again: `supabase functions deploy omar-ask --no-verify-jwt --project-ref mpdesdsdzgtofslbrdgy` (run in this folder).
