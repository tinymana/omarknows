# Gets Omar running on the streaming PC. Run in PowerShell:  irm https://www.omarknows.live/voice/fix.ps1 | iex
# Finds a Python that works, then hands over to fix.py, which does the rest and says what it is doing.
$omarPy = $null
$omarRoots = @($HOME) + @(Get-PSDrive -PSProvider FileSystem | ForEach-Object { $_.Root })
foreach ($r in $omarRoots) {
  foreach ($d in 'yourweather-voice', 'omar-voice', 'church-voice') {
    $p = Join-Path $r "$d\.venv\Scripts\python.exe"
    if (-not $omarPy -and (Test-Path $p)) {
      try { & $p -c "import fastapi, uvicorn"; if ($LASTEXITCODE -eq 0) { $omarPy = $p } else { Write-Host "Skipping $p (not complete)" } } catch { Write-Host "Skipping $p (it will not run)" }
    }
  }
}
if ($omarPy) {
  Write-Host "Using $omarPy"
  $omarFix = Join-Path $env:TEMP 'omar_fix.py'
  Invoke-WebRequest "https://www.omarknows.live/voice/fix.py?$(Get-Random)" -OutFile $omarFix -UseBasicParsing
  & $omarPy $omarFix
} else {
  Write-Host "PROBLEM: no working voice setup was found on this PC (looked for yourweather-voice on every drive)." -ForegroundColor Red
  Write-Host "If this is not the streaming PC, run the line there. If it is, send Claude a screenshot of this window." -ForegroundColor Yellow
}
