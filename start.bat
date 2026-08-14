@echo off
cd /d "%~dp0"
echo Starting Agent Platform on http://localhost:8756
node server.js
pause
