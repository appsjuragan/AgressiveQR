@echo off
setlocal
set PATH=D:\;D:\dotnet;%PATH%
title Our QR Engine Launcher

echo ============================================================
echo [1/5] CLEANING ENVIRONMENT...
echo ============================================================

echo.

echo ============================================================
echo [2/5] SYNCING ASSETS ^& PUBLISHING...
echo ============================================================

echo.

echo ============================================================
echo [3/5] STARTING DECODER ENGINE...
echo ============================================================

echo.

echo ============================================================
echo [4/5] BRIDGING NGROK TUNNEL...
echo ============================================================
cd /d "%~dp0"
start "" /b ngrok start --all --config .\ngrok.yml
echo.

echo ============================================================
echo [5/5] LAUNCHING DESKTOP UI...
echo ============================================================
powershell -Command "Start-Sleep -Seconds 4" >nul

echo.

echo ------------------------------------------------------------
echo SUCCESS: App is running!
echo LOCAL UI:   http://
echo MOBILE UI:  (Check Ngrok Dashboard at http://localhost:4040)
echo ------------------------------------------------------------
echo Press any key to stop the processes and exit...
pause >nul

echo Stopping processes...

exit
