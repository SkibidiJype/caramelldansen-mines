@echo off
setlocal
title Mines Bomb - keep this window open while you play
cd /d "%~dp0"

rem Use the first free port from 8000 up, in case another project is running.
set PORT=
for /f %%p in ('powershell -NoProfile -Command "$used = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port; 8000..8099 | Where-Object { $used -notcontains $_ } | Select-Object -First 1"') do set PORT=%%p
if not defined PORT set PORT=8000

echo.
echo   Mines Bomb is running at http://localhost:%PORT%
echo   Keep this window open while you play. Close it to stop.
echo.

rem Open the browser about a second from now, once the server is up.
start "" /b cmd /c "ping -n 2 127.0.0.1 >nul & start http://localhost:%PORT%/?t=%RANDOM%"

rem "--version" also weeds out the Microsoft Store placeholder for Python.
python --version >nul 2>&1
if not errorlevel 1 (
  python -m http.server %PORT% --bind 127.0.0.1
  goto :eof
)
node --version >nul 2>&1
if not errorlevel 1 (
  node server.js %PORT%
  goto :eof
)

echo   The server could not start. Install Python from https://www.python.org/downloads/
echo   (tick "Add python.exe to PATH"), then run this file again.
pause
