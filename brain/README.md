# Omar's brain

With it, Omar answers anything. Without it, he still has the course, 170 capitals, arithmetic and about 60 topics.

It runs as the function `omar-ask` in the **aim-tv** Supabase project (shared, so it costs nothing extra). It only uses one small table, `omar_usage`.

**Switch it on:** Supabase > aim-tv > Edge Functions > Secrets > add `OMAR_ANTHROPIC_KEY` with a key from platform.claude.com.
**Check it:** open https://mpdesdsdzgtofslbrdgy.supabase.co/functions/v1/omar-ask and look for `"key":true`.

Limits: 500 answers and 200 stream bits a day (change with the secrets `OMAR_DAILY_CAP` and `OMAR_RIFF_CAP`), 8 questions a minute per visitor.

Change his personality in `persona.txt`, run `node tools/persona.mjs`, then deploy again: `supabase functions deploy omar-ask --no-verify-jwt --project-ref mpdesdsdzgtofslbrdgy` (run in this folder).

# Omar's real voice

`omar-voice` says his new answers in his own ElevenLabs voice and keeps every recording (Storage bucket `omar-voice`), so the same line is only paid for once. It refuses any text Omar did not say.

**Switch it on:** Supabase > aim-tv > Edge Functions > Secrets > add `OMAR_ELEVENLABS_KEY`, a restricted ElevenLabs key with Text to Speech access only.
**Check it:** open https://mpdesdsdzgtofslbrdgy.supabase.co/functions/v1/omar-voice and look for `"key":true`.

Limit: 8,000 characters of new answers a day (secret `OMAR_VOICE_CAP`). Past that, or with no credits left, he mumbles with captions and the show goes on. Keys never go in this repository: it is public.

The script (lessons and built-in lines) is recorded in the same voice and kept in that bucket under `script/`; `studio` in `show/config.js` points there. The copies in `show/assets/voice` are the spare, used if a studio recording is missing. If a line is reworded, record it again so its words and sound match.
