@echo off
rem Startet Desert Convoy auf diesem Rechner. Fehlt Node.js, wird es einmalig von nodejs.org in den Ordner .node geladen (nichts wird installiert).
chcp 65001 >nul
title Desert Convoy
cd /d "%~dp0"
set "V=v26.15.1"
set "N="
where node >nul 2>nul && node -e "process.exit(+process.versions.node.split('.')[0]>=18?0:1)" >nul 2>nul && set "N=node"
if defined N goto los
set "A=win-x64"
set "H=d2547f11d5f9b9d227c73ae32ce7c47ea9acfdf1fe77421268909c5e0c37de1e"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "A=win-arm64"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "H=41319cc1ed09ff2ec785fcc23343867d03e9479c5ebed3546a7fa50fb220729a"
set "N=.node\node-%V%-%A%\node.exe"
if exist "%N%" goto los
echo Einmalige Vorbereitung: Node.js wird geladen, rund 40 MB. Bitte warten ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; New-Item -ItemType Directory -Force .node | Out-Null; Invoke-WebRequest -UseBasicParsing 'https://nodejs.org/dist/%V%/node-%V%-%A%.zip' -OutFile '.node\node.zip'; if ((Get-FileHash '.node\node.zip' -Algorithm SHA256).Hash -ne '%H%') { Remove-Item '.node\node.zip'; throw 'Datei beschaedigt' }; Expand-Archive -Force '.node\node.zip' '.node'; Remove-Item '.node\node.zip'"
if not exist "%N%" (
  echo Laden gescheitert. Ist der Rechner im Internet? Sonst Node.js von https://nodejs.org installieren.
  pause
  exit /b 1
)
:los
"%N%" server\server.mjs %*
if errorlevel 1 pause
