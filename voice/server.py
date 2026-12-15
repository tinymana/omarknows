"""OMAR KNOWS stream server, for the PC that streams.

- Says brand new answers in Omar's voice (Chatterbox Turbo, cloned from omar_ref.wav).
- Reads questions from the YouTube live chat and hands them to the show.
- Serves the show at http://127.0.0.1:8006/ so OBS can use it.

Runs on port 8006, next to the yourweather.live (8004) and Church of Claude (8005) servers.
Settings live in settings.txt beside this file. Edit it any time; it is read again every minute.
"""
import collections, hashlib, io, json, mimetypes, os, re, threading, time, urllib.parse, urllib.request
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, RedirectResponse, Response
import uvicorn

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.environ.get("OMAR_SITE", "https://www.omarknows.live")
YT = os.environ.get("OMAR_YT", "https://www.googleapis.com/youtube/v3")
PORT = 8006
VOICE_VERSION = "v1"  # bump when omar_ref.wav changes, so old recordings are not reused
VERSION = "2026-12-15 · 1"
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
chat_state = {"status": "off: add YOUTUBE_KEY and YOUTUBE_LINK to settings.txt"}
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

def yt(path, **q):
    with urllib.request.urlopen(f"{YT}/{path}?{urllib.parse.urlencode(q)}", timeout=20) as r:
        return json.load(r)

def video_id(link):
    m = re.search(r"(?:v=|youtu\.be/|/live/|/video/|^)([\w-]{11})(?:$|[?&/#])", link or "")
    return m.group(1) if m else None

def chat_worker():
    chat, page, vid, started = None, None, None, time.time()
    while True:
        s = settings(); key, v = s.get("YOUTUBE_KEY"), video_id(s.get("YOUTUBE_LINK"))
        pause = max(10, int(re.sub(r"\D", "", s.get("CHAT_SECONDS", "")) or 45))  # 45 s stays inside the free daily quota around the clock
        if not key or not v:
            chat_state["status"] = "off: add YOUTUBE_KEY and YOUTUBE_LINK to settings.txt"; time.sleep(15); continue
        try:
            if v != vid or not chat:
                items = yt("videos", part="liveStreamingDetails", id=v, key=key).get("items", [])
                chat = (items[0].get("liveStreamingDetails") or {}).get("activeLiveChatId") if items else None; vid, page = v, None
                if not chat:
                    chat_state["status"] = "that video is not live, or its chat is off"; time.sleep(120); continue
            d = yt("liveChat/messages", liveChatId=chat, part="snippet,authorDetails", maxResults=200, key=key, **({"pageToken": page} if page else {}))
            first, page = page is None, d.get("nextPageToken")
            if not first:  # the first page is old history
                for m in d.get("items", []):
                    if m["snippet"].get("type") == "textMessageEvent":
                        a = m["authorDetails"]; take(a.get("channelId", "?"), a.get("displayName", "Somebody"), m["snippet"].get("displayMessage", ""))
            chat_state["status"] = "listening"
            if d.get("offlineAt"):
                chat = None
            time.sleep(max(pause, d.get("pollingIntervalMillis", 0) / 1000))
        except urllib.error.HTTPError as e:
            body = e.read().decode(errors="replace")[:200]
            chat_state["status"] = f"YouTube said no ({e.code}): " + ("daily quota used up, it resets at midnight Pacific" if "quota" in body.lower() else "check the key and the link")
            print("chat:", chat_state["status"], flush=True); chat = None; time.sleep(600 if e.code == 403 else 60)
        except Exception as e:
            chat_state["status"] = "no connection to YouTube, trying again"; print("chat:", e, flush=True); time.sleep(60)

# ---------------------------------------------------------------- web
app = FastAPI()

@app.get("/health")
def health():
    return {"ok": True, "version": VERSION, "voice": model is not None, "voice_error": voice_error, "chat": chat_state["status"], "waiting": len(inbox)}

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
    return {"items": [m for m in inbox if m["id"] > after and time.time() - m["at"] < 600][:3]}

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
    threading.Thread(target=load_voice, daemon=True).start(); threading.Thread(target=chat_worker, daemon=True).start()
    print(f"\nOMAR KNOWS stream server. Leave this window open.\nThe show: http://127.0.0.1:{PORT}/\nCheck-up: http://127.0.0.1:{PORT}/health\n", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
