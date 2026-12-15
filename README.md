# Omar Knows

Omar is a puppet who knows everything and would like you to notice. He teaches one topic a month in 28 daily lessons, and anyone can interrupt him by typing a question. This month: Call of Duty, beginner to pro in 4 weeks.

| Path | What it is |
| --- | --- |
| `index.html`, `style.css`, `site.js` | The website, www.omarknows.live |
| `show/` | The live 3D show with the chat |
| `show/course.js` | This month's topic: lessons, board notes, homework, start date and outfit |
| `show/omar.js` | Comebacks, mailbag, and the answers he knows without the AI brain |
| `show/config.js` | Where the AI brain lives. Empty means it is off |
| `show/assets/outfits/` | Omar's wardrobe: `fatigues`, `suit` |
| `show/assets/voice/` | His recorded lines |
| `voice/` | The 24/7 YouTube stream server for the PC ([steps](voice/README.md)) |
| `brain/` | His personality (`persona.txt`) and the answer service |
| `tools/` | Exporters from Blender and the build scripts |

## Put the site online

On GitHub: **Settings > Pages > Deploy from a branch > main, / (root)**. The `CNAME` file already asks for www.omarknows.live. At your domain company, add a **CNAME** record for `www` pointing to `tinymana.github.io`.

## Start a new month

1. Replace the contents of `show/course.js` (28 days, same shape).
2. Set `starts` to the first day and `outfit` to a folder in `show/assets/outfits`.
3. Record the new lines, then run `node tools/voice_index.mjs`. Lines with no recording use puppet mumble and captions.

## New outfit or set

```
python3 tools/export_omar.py Omar_Suit.blend show/assets/outfits/suit
python3 tools/export_set.py OmarKnows_Studio.blend set_out
```

Both need `pip install bpy numpy`. Outfits must keep the same body and part names as `Omar_CleanShaven.blend`.

## Run it on your computer

`python3 -m http.server 8000`, then open http://localhost:8000/

A comedy show by Tiny Mana Studios. Not affiliated with or endorsed by Activision, Call of Duty or the U.S. Army.
