@echo off
title SignBridge AI - Two-Way Deaf & Mute Communication Mediator
cd /d "%~dp0"
echo Starting SignBridge AI Server at http://localhost:8000 ...
start "" "http://localhost:8000"
".\venv\Scripts\python.exe" "ai-services\server.py"
pause
