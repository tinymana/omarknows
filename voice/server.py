"""OMAR KNOWS stream server, for the PC that streams.

- Says brand new answers in Omar's voice (Chatterbox Turbo, cloned from omar_ref.wav).
- Reads questions from the YouTube live chat and hands them to the show.
- Serves the show at http://127.0.0.1:8006/ so OBS can use it.

Runs on port 8006, next to the yourweather.live (8004) and Church of Claude (8005) servers.
Add the YouTube key at http://127.0.0.1:8006/setup. It is kept in settings.txt beside this file.
"""
import calendar, collections, hashlib, io, json, mimetypes, os, re, threading, time, urllib.error, urllib.parse, urllib.request
from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse, Response
import uvicorn

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.environ.get("OMAR_SITE", "https://www.omarknows.live")
YT = os.environ.get("OMAR_YT", "https://www.googleapis.com/youtube/v3")
PORT = 8006
VOICE_VERSION = "v1"  # bump when omar_ref.wav changes, so old recordings are not reused
VERSION = "2026-12-17 · 2"
CHANNEL = "https://www.youtube.com/@watchtpn"  # whose live chat he reads when settings.txt has no link
CACHE = os.path.join(HERE, "cache"); os.makedirs(CACHE, exist_ok=True)
KEEP = 4000  # recorded lines kept on disk (a few GB at most); the oldest go first

# ---------------------------------------------------------------- settings
def settings():
    s = {}
    try:
        with open(os.path.join(HERE, "settings.txt"), encoding="utf-8-sig") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1); s[k.strip().upper()] = v.strip().strip('"')
    except FileNotFoundError:
        pass
    return s

# ---------------------------------------------------------------- voice
model, lock, voice_error = None, threading.Lock(), None
def load_voice():
    global model, voice_error
    try:
        import torch, perth
        if getattr(perth, "PerthImplicitWatermarker", None) is None:  # its helper needs pkg_resources; fall back so the server still runs
            perth.PerthImplicitWatermarker = perth.DummyWatermarker
        from chatterbox.tts_turbo import ChatterboxTurboTTS
        device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"Loading Omar's voice on {device} (the first time downloads the model)...", flush=True)
        m = ChatterboxTurboTTS.from_pretrained(device=device)
        m.prepare_conditionals(os.path.join(HERE, "omar_ref.wav"))
        m.generate("Canberra. Next.")
        model = m
        print("Omar's voice is ready.", flush=True)
    except Exception as e:
        voice_error = str(e)
        print("Omar's voice could not load, so new answers will be puppet mumble:", e, flush=True)

def wav(text):
    import soundfile as sf
    p = os.path.join(CACHE, hashlib.sha1(f"{VOICE_VERSION}|{text}".encode()).hexdigest() + ".wav")
    if os.path.exists(p):
        os.utime(p)
        with open(p, "rb") as f:
            return f.read()
    with lock:
        t = time.time(); y = model.generate(text).squeeze(0).cpu().numpy()
    b = io.BytesIO(); sf.write(b, y, model.sr, format="WAV", subtype="PCM_16"); data = b.getvalue()
    print(f"said in {time.time() - t:.1f}s | {text[:80]}", flush=True)
    try:
        with open(p + ".tmp", "wb") as f:
            f.write(data)
        os.replace(p + ".tmp", p)
        old = sorted((os.path.join(CACHE, n) for n in os.listdir(CACHE) if n.endswith(".wav")), key=os.path.getmtime)
        for x in old[:-KEEP]:
            os.remove(x)
    except OSError as e:
        print("could not save a line (is the drive full?):", e, flush=True)
    return data

# ---------------------------------------------------------------- YouTube chat
inbox, last_by_author, next_id = collections.deque(maxlen=40), {}, [1]
NO_KEY = f"off: add your YouTube key at http://127.0.0.1:{PORT}/setup"
chat_state = {"status": NO_KEY, "seen": 0.0, "look": 0.0}
spent = {"day": "", "units": 0}  # YouTube gives 10,000 free units a day
wake = threading.Event()
BAD = re.compile(r"https?:|www\.|\b[\w-]+\.(com|net|org|gg|ly|live|xyz|ru)\b", re.I)

def question(text):
    """The question in a chat message, or None. Counts if it has a question mark, says Omar, or starts with !omar or !ask."""
    t = re.sub(r":[\w-]+:", " ", text); t = re.sub(r"\s+", " ", t).strip()
    if BAD.search(t):
        return None
    cmd = re.match(r"!(omar|ask)\b[\s,:]*", t, re.I)
    if cmd:
        t = t[cmd.end():]
    elif "?" not in t and not re.search(r"\bomar\b", t, re.I):
        return None
    return t[:240] if len(re.sub(r"\W", "", t)) >= 2 else None

def take(author_id, name, text, now=None):
    now = now or time.time(); q = question(text)
    if not q or now - last_by_author.get(author_id, 0) < 45:
        return False
    last_by_author[author_id] = now
    inbox.append({"id": next_id[0], "name": re.sub(r"[^\w .'-]", "", name.lstrip("@"))[:24], "text": q, "at": now}); next_id[0] += 1
    print(f"chat | {name}: {q}", flush=True)
    return True

def yt(path, units=1, **q):
    day = time.strftime("%Y-%m-%d")
    if spent["day"] != day:
        spent.update(day=day, units=0)
    spent["units"] += units
    with urllib.request.urlopen(f"{YT}/{path}?{urllib.parse.urlencode(q)}", timeout=20) as r:
        return json.load(r)

def video_id(link):
    m = re.search(r"(?:v=|youtu\.be/|/live/|/video/|^)([\w-]{11})(?:$|[?&/#])", link or "")
    return m.group(1) if m else None

reason = [""]
def live_chat(ids, key):
    """(video, its chat) for the first of these videos that is live with its chat on, else None. Leaves what it noticed in `reason`."""
    if not ids:
        return None
    for v in yt("videos", part="liveStreamingDetails,snippet,status", id=",".join(ids[:50]), key=key).get("items", []):
        d, now = v.get("liveStreamingDetails") or {}, (v.get("snippet") or {}).get("liveBroadcastContent")
        if d.get("activeLiveChatId") and not d.get("actualEndTime") and (d.get("actualStartTime") or len(ids) == 1):
            return v["id"], d["activeLiveChatId"]
        if now == "live" or (d.get("actualStartTime") and not d.get("actualEndTime")):
            reason[0] = "the stream is live, but its chat is off" + (" because it is marked as made for kids" if (v.get("status") or {}).get("madeForKids") else ". Turn chat on in YouTube Studio")
        elif now == "upcoming" and not reason[0]:
            reason[0] = "a stream is scheduled but has not started. Click Start Streaming in OBS"
    return None

channels, searched = {}, [0.0]
def find_live(link, key):
    """The live video on a channel, so a restarted stream needs no new link. A link to one video is tried first."""
    v = video_id(link); reason[0] = ""
    hit = live_chat([v], key) if v else None
    if hit:
        return hit
    where = link if link and not v else CHANNEL
    if where not in channels:
        m = re.search(r"channel/(UC[\w-]{22})|@([\w.-]+)", where)
        if not m:
            raise ValueError("YOUTUBE_LINK in settings.txt is not a YouTube link")
        items = yt("channels", part="contentDetails", key=key, **({"id": m.group(1)} if m.group(1) else {"forHandle": "@" + m.group(2)})).get("items", [])
        if not items:
            raise ValueError("that YouTube channel was not found")
        channels[where] = (items[0]["id"], items[0]["contentDetails"]["relatedPlaylists"]["uploads"])
    cid, uploads = channels[where]
    try:
        hit = live_chat([x["contentDetails"]["videoId"] for x in yt("playlistItems", part="contentDetails", playlistId=uploads, maxResults=25, key=key).get("items", [])], key)
    except urllib.error.HTTPError as e:
        if e.code != 404:  # a channel with no videos yet has no list
            raise
    if not hit and time.time() - searched[0] > 1200:  # searches have their own limit of 100 a day
        searched[0] = time.time()
        hit = live_chat([x["id"]["videoId"] for x in yt("search", part="id", channelId=cid, eventType="live", type="video", maxResults=5, key=key).get("items", [])], key)
    return hit

def pause():
    """Quick while he is on the air. Slower once a good part of the free daily quota is used, so it always lasts the day."""
    n = int(re.sub(r"\D", "", settings().get("CHAT_SECONDS", "")) or 0)
    return max(10, n) if n and n != 45 else 15 if spent["units"] < 3000 else 60

def age(m):
    try:
        return time.time() - calendar.timegm(time.strptime(m["snippet"]["publishedAt"][:19], "%Y-%m-%dT%H:%M:%S"))
    except (KeyError, ValueError):
        return 1e9

def on_air():
    return time.time() - chat_state["seen"] < 30  # the show page asks for questions every few seconds while it plays

def chat_worker():
    chat = page = used = None; done = collections.deque(maxlen=600)
    def rest(s):
        wake.wait(s); wake.clear()
    while True:
        s = settings(); key, link = s.get("YOUTUBE_KEY"), s.get("YOUTUBE_LINK")
        if not key:
            chat_state["status"] = NO_KEY; chat = None; rest(15); continue
        if (key, link) != used:
            used, chat = (key, link), None; searched[0] = 0.0
        if not on_air() and chat_state["status"] not in (NO_KEY, "checking") and time.time() > chat_state["look"]:  # off the air: spend nothing
            if chat:
                chat_state["status"] = "ready: he reads the chat while his show is on"; chat = None
            rest(3); continue
        try:
            if not chat:
                hit = find_live(link, key); page = None
                if not hit:
                    chat_state["status"] = reason[0] or "no public live stream on the channel right now. If the stream is unlisted, paste its link below"; rest(60); continue
                chat = hit[1]; print("chat: reading https://www.youtube.com/watch?v=" + hit[0], flush=True)
            d = yt("liveChat/messages", units=5, liveChatId=chat, part="snippet,authorDetails", maxResults=200, key=key, **({"pageToken": page} if page else {}))
            page = d.get("nextPageToken")
            for m in d.get("items", []):
                if m["snippet"].get("type") == "textMessageEvent" and m.get("id") not in done and age(m) < 180:  # older ones have stopped waiting
                    done.append(m.get("id")); a = m["authorDetails"]
                    take(a.get("channelId", "?"), a.get("displayName", "Somebody"), m["snippet"].get("displayMessage", ""))
            chat_state["status"] = "listening"
            if d.get("offlineAt"):
                chat = None
            rest(max(pause(), d.get("pollingIntervalMillis", 0) / 1000))
        except urllib.error.HTTPError as e:
            body = e.read().decode(errors="replace").lower(); chat = None
            why = ("daily quota used up, it resets at midnight Pacific" if "quota" in body else "turn on YouTube Data API v3 for this key's project" if "has not been used" in body or "accessnotconfigured" in body
                   else "this key has a restriction that blocks him" if "blocked" in body else "the key is wrong" if "api key not valid" in body or "badrequest" in body else "that chat has ended or is off")
            chat_state["status"] = f"YouTube said no ({e.code}): {why}"
            print("chat:", chat_state["status"], flush=True); rest(600 if "quota" in body else 60)
        except ValueError as e:
            chat = None; chat_state["status"] = str(e); rest(60)
        except Exception as e:
            chat = None; chat_state["status"] = "no connection to YouTube, trying again"; print("chat:", type(e).__name__, flush=True); rest(60)

def save_setting(name, value):
    p = os.path.join(HERE, "settings.txt")
    try:
        with open(p, encoding="utf-8-sig") as f:
            lines = f.read().splitlines()
    except FileNotFoundError:
        lines = []
    hit = [i for i, x in enumerate(lines) if re.match(rf"\s*{name}\s*=", x, re.I)]
    for i in hit:
        lines[i] = f"{name}={value}"
    if not hit:
        lines.append(f"{name}={value}")
    with open(p + ".tmp", "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    os.replace(p + ".tmp", p)

SETUP = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Omar: YouTube chat</title>
<style>body{font:18px/1.5 system-ui;background:#0b2226;color:#f4ecd8;max-width:34rem;margin:8vh auto;padding:0 1.2rem}h1{color:#f7c948;line-height:1.15}input{width:100%;box-sizing:border-box;font:inherit;padding:.7rem;border-radius:.5rem;border:1px solid #5b7a7d;background:#06161a;color:inherit}button{font:inherit;font-weight:700;margin:.9rem 0;padding:.7rem 1.4rem;border:0;border-radius:.5rem;background:#f7c948;color:#14110a;cursor:pointer}#s{font-weight:600;min-height:3em}</style>
<h1>Let Omar read the YouTube chat</h1><p>Everything here is saved only on this PC.</p>
<form id="f"><label for="k">YouTube API key</label><input id="k" type="password" autocomplete="off"><label for="l" style="display:block;margin-top:1rem">Stream link, only if the stream is unlisted</label><input id="l" type="text" autocomplete="off" placeholder="https://www.youtube.com/watch?v=..."><button>Save and check</button></form><p id="s" role="status"></p>
<script>const S=document.getElementById('s'),show=async()=>{try{const j=await(await fetch('/health')).json();S.textContent='Chat: '+j.chat;document.getElementById('k').placeholder=j.key?'saved already':'paste it here';return j.chat}catch{S.textContent='Omar\\'s server is not answering.'}};show();
document.getElementById('f').onsubmit=async e=>{e.preventDefault();S.textContent='Checking...';const r=await fetch('/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:document.getElementById('k').value.trim(),link:document.getElementById('l').value.trim()})});if(!r.ok){S.textContent=(await r.json()).error;return}document.getElementById('k').value='';for(let i=0;i<20;i++){await new Promise(r=>setTimeout(r,1000));const c=await show();if(c&&c!='checking')break}}</script></html>"""

# ---------------------------------------------------------------- web
app = FastAPI()

@app.get("/health")
def health():
    return {"ok": True, "version": VERSION, "voice": model is not None, "voice_error": voice_error, "chat": chat_state["status"], "key": bool(settings().get("YOUTUBE_KEY")), "waiting": len(inbox), "youtube_units_today": spent["units"] if spent["day"] == time.strftime("%Y-%m-%d") else 0}

@app.post("/tts")
def tts(body: dict):
    text = str(body.get("text") or "").strip()[:500]
    if not text:
        return JSONResponse({"error": "no text"}, status_code=400)
    if model is None:
        return JSONResponse({"error": "voice is not loaded"}, status_code=503)
    return Response(wav(text), media_type="audio/wav")

@app.get("/chat")
def chat(after: int = 0):
    """Questions newer than `after`. Anything older than ten minutes is dropped: nobody is waiting any more."""
    if not on_air():
        wake.set()  # his show just came on
    chat_state["seen"] = time.time()
    return {"items": [m for m in inbox if m["id"] > after and time.time() - m["at"] < 600][:3]}

@app.get("/setup")
def setup_page():
    return HTMLResponse(SETUP)

@app.post("/setup")
def setup_save(body: dict, request: Request):
    if request.headers.get("origin", "").rstrip("/") not in (f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}"):
        return JSONResponse({"error": "open this page on the PC itself"}, status_code=403)
    key = str(body.get("key") or "").strip()
    link = str(body.get("link") or "").strip(); have = settings().get("YOUTUBE_KEY")
    if link and not (video_id(link) and "youtu" in link):
        return JSONResponse({"error": "That isn't a link to a YouTube video. Copy it from the Share button on the stream."}, status_code=400)
    if (key or not have) and not re.fullmatch(r"[\w-]{20,100}", key):
        return JSONResponse({"error": "That doesn't look like an API key. It should be one long line of letters and numbers."}, status_code=400)
    if key:
        save_setting("YOUTUBE_KEY", key)
    if link:
        save_setting("YOUTUBE_LINK", link)
    searched[0] = 0.0; chat_state.update(status="checking", look=time.time() + 300); wake.set()  # keep looking for a few minutes, even while his show is off
    return {"ok": True}

files = {}
def site_file(path):
    fresh = path.endswith((".html", ".js", ".css", ".json", "/"))
    hit = files.get(path)
    if hit and (not fresh or time.time() - hit[2] < 60):
        return hit
    try:
        with urllib.request.urlopen(urllib.request.Request(f"{SITE}/{path}", headers={"User-Agent": "omar-stream"}), timeout=120) as r:
            files[path] = (r.read(), r.headers.get("Content-Type") or mimetypes.guess_type(path)[0] or "application/octet-stream", time.time())
        return files[path]
    except Exception:
        if hit:
            return hit
        raise

@app.get("/")
def root():
    return RedirectResponse("/show/?stream")

@app.get("/{path:path}")
def site(path: str):
    if path.split("/")[0] not in ("show", "fonts", "media", "brain") or ".." in path:
        return JSONResponse({"error": "not found"}, status_code=404)
    try:
        body, ctype, _ = site_file(path)
    except Exception as e:
        return JSONResponse({"error": f"could not load {path}: {e}"}, status_code=502)
    return Response(body, media_type=ctype, headers={"Cache-Control": "no-cache"})

if __name__ == "__main__":
    threading.Thread(target=chat_worker, daemon=True).start()
    v = threading.Timer(3, load_voice); v.daemon = True; v.start()  # after the pages are up: loading the voice can hold everything else back
    print(f"\nOMAR KNOWS stream server. Leave this window open.\nThe show: http://127.0.0.1:{PORT}/\nCheck-up: http://127.0.0.1:{PORT}/health\n", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
