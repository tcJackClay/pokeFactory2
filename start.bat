@echo off
cd /d "%~dp0"
echo Starting Poke'Catch Local Server on http://127.0.0.1:3000/ ...
node server\server.mjs
pause
