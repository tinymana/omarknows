# The 24/7 stream

Runs on the Windows streaming PC, next to the weather and church servers (port 8006).

1. In PowerShell: `irm https://www.omarknows.live/voice/install.ps1 | iex`
2. Open http://127.0.0.1:8006/setup on that PC and paste your YouTube API key.
3. In OBS, add a **Browser Source**: `http://127.0.0.1:8006/`, 1920 x 1080, 30 FPS, with **Control audio via OBS** ticked.
4. Check http://127.0.0.1:8006/health: `"voice":true` and `"chat":"listening"`.

Next time, double-click `start.bat`. He finds the live video on @watchtpn by himself, even after a restart. Unlisted streams need their link in `settings.txt`.

Omar answers chat messages that have a question mark, mention Omar, or start with `!omar`. He skips links, one person asking again within 45 seconds, and anything rude. The chat is read every 15 seconds while his show is on and not at all when it is off, which fits YouTube's free daily quota.

Address options: `?stream&gap=420` sets how many seconds pass between new AI bits (default 420).

Not starting, or the page says "refused to connect"? On the streaming PC, in PowerShell: `irm https://www.omarknows.live/voice/fix.ps1 | iex`. It updates him, starts him in that window and says what is wrong if he can't start.
