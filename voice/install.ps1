# OMAR KNOWS stream server installer for the Windows streaming PC.
# Run in PowerShell:  irm https://www.omarknows.live/voice/install.ps1 | iex
# Reuses the Python, PyTorch and voice model from the yourweather.live voice server when it finds them, so there are no big downloads.
$ErrorActionPreference = "Stop"
$Base = if ($env:OMAR_SITE) { "$($env:OMAR_SITE)/voice" } else { "https://www.omarknows.live/voice" }
Write-Host ""; Write-Host "=== Omar Knows stream server setup ===" -ForegroundColor Yellow
function Step($what) { if ($LASTEXITCODE -ne 0) { Write-Host "STOPPED: $what failed (see the red text above). Send a screenshot of this window." -ForegroundColor Red; throw "install stopped" } }
# look for the weather channel's voice server in the home folder and on every drive
$roots = @($HOME) + (Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Free -gt 0 } | ForEach-Object { $_.Root })
$Weather = $env:YW_DIR
if (-not $Weather) {
  foreach ($r in $roots) {
    $c = @(Join-Path $r "yourweather-voice") + (Get-ChildItem $r -Directory -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName "yourweather-voice" })
    $Weather = $c | Where-Object { Test-Path (Join-Path $_ ".venv\Scripts\python.exe") } | Select-Object -First 1
    if ($Weather) { break }
  }
}
$Dir = if ($env:OMAR_DIR) { $env:OMAR_DIR } elseif ($Weather) { Join-Path (Split-Path $Weather) "omar-voice" } else { Join-Path $HOME "omar-voice" }
Write-Host "Installing into $Dir"; New-Item -ItemType Directory -Force -Path $Dir | Out-Null; Set-Location $Dir
$t = [int][double]::Parse((Get-Date -UFormat %s))
foreach ($f in "server.py", "omar_ref.wav") { Invoke-WebRequest "$Base/$f`?$t" -OutFile $f -UseBasicParsing }
if (-not (Test-Path "settings.txt")) { Invoke-WebRequest "$Base/settings.txt?$t" -OutFile "settings.txt" -UseBasicParsing }
if ($Weather) {
  Write-Host "Found the yourweather.live voice server in $Weather. Sharing its Python and voice model." -ForegroundColor Green
  $py = Join-Path $Weather ".venv\Scripts\python.exe"; $hf = Join-Path $Weather "models"
} else {
  Write-Host "No weather voice server found, so this needs about 6 GB of downloads." -ForegroundColor Yellow
  $hf = Join-Path $Dir "models"; $env:UV_CACHE_DIR = Join-Path $Dir "uv-cache"; $env:UV_PYTHON_INSTALL_DIR = Join-Path $Dir "python"
  $env:Path = (Join-Path $HOME ".local\bin") + ";" + $env:Path
  if (-not (Get-Command uv -ErrorAction SilentlyContinue)) { powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex" }
  uv venv -p 3.11 --allow-existing .venv; Step "Setting up Python"
  $py = Join-Path $Dir ".venv\Scripts\python.exe"
  uv pip install --python $py torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cu124; Step "Installing PyTorch"
  uv pip install --python $py chatterbox-tts fastapi "uvicorn[standard]" "setuptools<81"; Step "Installing Chatterbox"
}
Set-Content -Path (Join-Path $Dir "start.bat") -Value ("@echo off`r`ntitle Omar Knows stream server`r`nset HF_HOME=" + $hf + "`r`ncd /d `"" + $Dir + "`"`r`n:again`r`n`"" + $py + "`" server.py`r`necho The server stopped. Starting it again in 10 seconds. Close this window to stop for good.`r`ntimeout /t 10`r`ngoto again")
Write-Host ""; Write-Host "=== Installed ===" -ForegroundColor Green
Write-Host "1. Notepad is opening settings.txt. Put in your YouTube key and the live link, then save. (You can do this later.)"
Write-Host "2. The server starts in its own window. Next time, double-click start.bat in $Dir"
Write-Host "3. The show is at http://127.0.0.1:8006/"
Start-Process notepad (Join-Path $Dir "settings.txt")
Start-Process (Join-Path $Dir "start.bat")
