@echo off
cd /d "%~dp0"
start "Zhuhai Weather Preview" cmd /k "node server.mjs"
timeout /t 2 /nobreak >nul
start "" "http://localhost:5173/"
