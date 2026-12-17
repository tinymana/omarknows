"""Gets Omar running on the streaming PC: newest files, a start button, then the server itself in this window.
Started by fix.ps1. Every step says what it is doing, so one screenshot shows what went wrong."""
import json, os, re, subprocess, sys, threading, time, urllib.request, webbrowser

SITE = os.environ.get("OMAR_SITE", "https://www.omarknows.live") + "/voice/"
HOME, WIN, PORT = os.path.expanduser("~"), os.name == "nt", 8006
ROOTS = [f"{c}:\\" for c in "DCEFGHIJKLMNOPQRSTUVWXYZ" if os.path.isdir(f"{c}:\\")] if WIN else []

def say(*a): print("[Omar]", *a, flush=True)
def get(name):
    with urllib.request.urlopen(urllib.request.Request(f"{SITE}{name}?{int(time.time())}", headers={"User-Agent": "omar-fix"}), timeout=60) as r:
        return r.read()
def run(*a):
    try: return subprocess.run(a, capture_output=True, text=True, errors="replace", timeout=20, stdin=subprocess.DEVNULL).stdout
    except (OSError, subprocess.SubprocessError): return ""

def folder():
    spots = [os.path.join(r, "omar-voice") for r in ROOTS + [HOME]]
    for s in spots + [None]:
        if s and os.path.exists(os.path.join(s, "server.py")): return s
    for s in spots[:1] + [os.path.join(HOME, "omar-voice")]:
        try: os.makedirs(s, exist_ok=True); return s
        except OSError: pass

def put(d, name, data):
    p = os.path.join(d, name)
    with open(p + ".new", "wb") as f: f.write(data)
    os.replace(p + ".new", p)

def models():
    """Where the voice model already is, so nothing big downloads again."""
    here = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(sys.executable))))
    for b in (os.path.join(desktop(), "Start Weather.bat"), os.path.join(here, "start.bat")):
        try:
            with open(b, encoding="utf-8", errors="replace") as f: m = re.search(r"(?im)^\s*set\s+\"?HF_HOME=([^\"\r\n]+)", f.read())
            if m and os.path.isdir(m.group(1).strip()): return m.group(1).strip()
        except OSError: pass
    m = os.path.join(here, "models")
    return m if os.path.isdir(m) else None

def desktop():
    if WIN:
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as k:
                return os.path.expandvars(winreg.QueryValueEx(k, "Desktop")[0])
        except OSError: pass
    return os.path.join(HOME, "Desktop")

def health():
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/health", timeout=4) as r: return json.load(r)
    except Exception: return None

def free_port():
    """Closes the Omar server that is already running, if there is one."""
    if not WIN: return
    for _ in range(3):
        pids = {l.split()[-1] for l in run("netstat", "-ano", "-p", "TCP").splitlines() if re.search(rf"127\.0\.0\.1:{PORT}\s+0\.0\.0\.0:0\s", l)}
        if not pids: return
        for p in pids: say("closing the Omar that was already running"); run("taskkill", "/PID", p, "/F")
        time.sleep(2)

def watch(done):
    t = time.time(); told = 0
    while not done.is_set() and time.time() - t < 240:
        h = health()
        if h:
            say("HE IS UP. Opening the page for your YouTube key. Keep this window open: closing it stops Omar.")
            if not os.environ.get("OMAR_NO_BROWSER"): webbrowser.open(f"http://127.0.0.1:{PORT}/setup")
            return
        if time.time() - t > told + 20: told += 20; say(f"still starting ({told} seconds)")
        done.wait(1)
    if not done.is_set(): say("PROBLEM: he still has not answered after 4 minutes. Send Claude a screenshot of this window.")

def main():
    d = folder()
    if not d: say("PROBLEM: could not make a folder for him."); return
    say("his folder is", d)
    try:
        server = get("server.py")
        if b"uvicorn" not in server: raise ValueError("the download was not complete")
        put(d, "server.py", server); say("newest files are in")
        for f in ("omar_ref.wav", "settings.txt"):
            if not os.path.exists(os.path.join(d, f)): put(d, f, get(f))
    except Exception as e:
        say("could not get the newest files:", e)
        if not os.path.exists(os.path.join(d, "server.py")): say("PROBLEM: and there is no older copy. Check the internet, then try again."); return
    env = {**os.environ, "PYTHONUNBUFFERED": "1", "PYTHONIOENCODING": "utf-8:replace"}; hf = models()
    if hf: env["HF_HOME"] = hf
    say("voice model:", hf or "the usual place")
    if WIN:
        try:
            lines = ["@echo off", "title Omar"] + ([f"set HF_HOME={hf}"] if hf else []) + [f'cd /d "{d}"', f'"{sys.executable}" server.py', "pause"]
            with open(os.path.join(desktop(), "Start Omar.bat"), "w", newline="\r\n") as f: f.write("\n".join(lines) + "\n")
            say("Start Omar is on your desktop for next time")
        except OSError as e: say("could not make the desktop button:", e)
    free_port()
    if health(): say("PROBLEM: something else is using his port. Close any other Omar window, then run this again."); return
    say("starting him now. This can take a minute or two.")
    done = threading.Event(); threading.Thread(target=watch, args=(done,), daemon=True).start()
    code = 0
    try: code = subprocess.call([sys.executable, "server.py"], cwd=d, env=env)
    except KeyboardInterrupt: pass
    except OSError as e: say(e); code = 1
    done.set(); say("Omar has stopped." if not code else f"PROBLEM: Omar stopped by himself (code {code}). The reason is in the lines above. Send Claude a screenshot of this window.")

main()
