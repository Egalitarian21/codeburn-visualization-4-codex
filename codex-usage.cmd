@echo off
setlocal

cd /d "%~dp0"
set "ROOT=%cd%"
set "PORT=32107"
set "URL=http://127.0.0.1:%PORT%/"
set "SERVER=%ROOT%\windows-dashboard\server.mjs"

if not exist "%SERVER%" (
  echo Missing dashboard server:
  echo %SERVER%
  pause
  exit /b 1
)

where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found in PATH.
  echo Install Node.js 22.13+ and try again.
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:%PORT%/healthz' -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; exit 1" >nul 2>nul
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -WindowStyle Hidden -FilePath 'node.exe' -ArgumentList @('%SERVER%') -WorkingDirectory '%ROOT%' | Out-Null"
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$deadline = (Get-Date).AddSeconds(10); do { try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:%PORT%/healthz' -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Milliseconds 300 } while ((Get-Date) -lt $deadline); exit 1"
  if errorlevel 1 (
    echo CodeBurn dashboard failed to start.
    echo Try this manually:
    echo   node "%SERVER%"
    pause
    exit /b 1
  )
)

where msedge >nul 2>nul
if errorlevel 1 (
  start "" "%URL%"
) else (
  start "" msedge --app="%URL%"
)

exit /b 0
