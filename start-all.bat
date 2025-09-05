@echo off
title UPI Service Architecture

echo 🚀 Starting UPI Service Architecture...
echo =====================================
echo.

REM Check if Node.js is installed
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo ❌ Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

REM Create logs directory
if not exist "logs" mkdir logs

echo 📋 Starting services...
echo.

REM Start SBI Bank Service
echo 🏦 Starting SBI Bank Service (Port 3001)...
cd bservices\sbi
start "SBI Bank Service" cmd /c "npm install >..\..\logs\sbi-install.log 2>&1 && node index.js >..\..\logs\sbi.log 2>&1"
cd ..\..
timeout /t 3 /nobreak >nul

REM Start ICICI Bank Service
echo 🏦 Starting ICICI Bank Service (Port 3002)...
cd bservices\icici
start "ICICI Bank Service" cmd /c "npm install >..\..\logs\icici-install.log 2>&1 && node index.js >..\..\logs\icici.log 2>&1"
cd ..\..
timeout /t 3 /nobreak >nul

REM Start NPCI Service
echo 🔄 Starting NPCI Service (Port 3000)...
cd npci
start "NPCI Service" cmd /c "npm install >..\logs\npci-install.log 2>&1 && node index.js >..\logs\npci.log 2>&1"
cd ..
timeout /t 5 /nobreak >nul

REM Start UPI Frontend
echo 💻 Starting UPI Frontend (Port 3003)...
cd upi
start "UPI Frontend" cmd /c "npm install >..\logs\upi-install.log 2>&1 && npm run dev >..\logs\upi.log 2>&1"
cd ..

echo.
echo 🎉 All services started successfully!
echo =====================================
echo.

echo 📱 Service URLs:
echo    • UPI Mobile App: http://localhost:3003
echo    • NPCI Service: http://localhost:3000
echo    • SBI Bank API: http://localhost:3001
echo    • ICICI Bank API: http://localhost:3002
echo.

echo 📄 Logs are available in the 'logs\' directory
echo    • logs\sbi.log - SBI Bank Service logs
echo    • logs\icici.log - ICICI Bank Service logs
echo    • logs\npci.log - NPCI Service logs
echo    • logs\upi.log - UPI Frontend logs
echo.

echo ⏳ Waiting for services to fully start...
timeout /t 15 /nobreak >nul

echo.
echo 🚀 UPI System is ready!
echo    Visit http://localhost:3003 to access the UPI Mobile App
echo.
echo    To create test data, run: create-test-data.bat
echo    To stop all services, close all service windows or run: stop-all.bat
echo.

pause