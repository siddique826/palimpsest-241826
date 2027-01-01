@echo off
setlocal
cd /d "%~dp0"
set COLLECTION=ash
set DB_FILE=ash.sqlite
set PORT=3002
if not exist dist\main.js (
 echo Run START.cmd once before ASH.cmd
 pause
 exit /b 1
)
echo Open http://127.0.0.1:3002/#/lab?id=appeal
if not exist .env node scripts/setup.cjs
call npm start
pause
