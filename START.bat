@echo off
title Security Console - Starting...

echo ========================================
echo   Security Console
echo ========================================
echo.

:: Set your Node.js path here (portable install)
set "NODEJS_PATH=%USERPROFILE%\nodejs"
set "PATH=%NODEJS_PATH%;%PATH%"

:: Verify node is accessible
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js not found at: %NODEJS_PATH%
    echo Update NODEJS_PATH in this file to your Node.js location.
    pause
    exit /b 1
)

echo [OK] Node.js found:
node --version
echo.

:: Kill any existing processes on our ports
echo Cleaning up old processes...
for %%p in (3000 3002 3003) do (
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr :%%p ^| findstr LISTENING 2^>nul') do (
        taskkill /PID %%a /F >nul 2>nul
    )
)
timeout /t 2 /nobreak >nul
echo.

:: Install portal dependencies if needed
if not exist "node_modules\react" (
    echo Installing portal dependencies...
    call npm install
    echo.
)

:: Start EDR backend (port 3002)
echo Starting EDR backend on port 3002...
start "EDR Backend" cmd /k "set "PATH=%NODEJS_PATH%;%PATH%" && cd "edr\backend" && node server.js"

:: Start XDR backend (port 3003)
echo Starting XDR backend on port 3003...
start "XDR Backend" cmd /k "set "PATH=%NODEJS_PATH%;%PATH%" && cd "xdr\backend" && node server.js"

:: Wait for backends (XDR needs time for Sentinel API calls)
echo Waiting for backends to initialize...
timeout /t 15 /nobreak >nul

:: Start Security Portal (port 3000)
echo Starting Security Portal on port 3000...
start "Security Portal" cmd /k "set "PATH=%NODEJS_PATH%;%PATH%" && npx react-scripts start"

:: Wait for portal to compile
echo Waiting for portal to compile...
timeout /t 20 /nobreak >nul

:: Open browser
start "" "http://localhost:3000"

echo.
echo ========================================
echo   Security Console is running!
echo ========================================
echo   Portal:  http://localhost:3000
echo   EDR:     http://localhost:3002
echo   XDR:     http://localhost:3003
echo.
echo   Close the terminal windows to stop.
echo ========================================
