@echo off
title Stop UPI Services

echo 🛑 Stopping UPI Service Architecture...
echo ======================================
echo.

REM Kill processes on specific ports
echo 🧹 Stopping services on UPI ports...

REM Stop processes on port 3000 (NPCI)
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000') do (
    echo Stopping process on port 3000 (PID: %%a)
    taskkill /PID %%a /F >nul 2>&1
)

REM Stop processes on port 3001 (SBI)
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3001') do (
    echo Stopping process on port 3001 (PID: %%a)
    taskkill /PID %%a /F >nul 2>&1
)

REM Stop processes on port 3002 (ICICI)  
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3002') do (
    echo Stopping process on port 3002 (PID: %%a)
    taskkill /PID %%a /F >nul 2>&1
)

REM Stop processes on port 3003 (UPI Frontend)
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3003') do (
    echo Stopping process on port 3003 (PID: %%a)
    taskkill /PID %%a /F >nul 2>&1
)

REM Kill any remaining Node.js processes that might be UPI services
echo.
echo 🔪 Stopping any remaining Node.js processes...
taskkill /F /IM node.exe >nul 2>&1
taskkill /F /IM "next-server.exe" >nul 2>&1

echo.
echo ✅ All UPI services have been stopped!
echo    You can restart the system with: start-all.bat
echo.

pause