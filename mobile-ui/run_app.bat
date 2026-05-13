@echo off
TITLE AggressiveQR Mobile UI + ngrok
cd /d "%~dp0"
SET PORT=9099

echo.
echo ==========================================
echo   AggressiveQR Mobile UI & ngrok Tunnel
echo ==========================================
echo.

:: Check if ngrok is installed
where ngrok >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] ngrok was not found in your PATH.
    echo Please install it from https://ngrok.com/download
    pause
    exit /b
)

echo [1/2] Starting Vite Dev Server on port %PORT%...
start "AggressiveQR-Vite" cmd /c "npm run dev"

echo [2/2] Waiting for server to initialize (5s)...
timeout /t 5 /nobreak > nul

echo.
echo [INFO] Exposing http://localhost:%PORT% to the public internet...
echo [INFO] Check the ngrok terminal for your public URL.
echo.

ngrok http %PORT%
