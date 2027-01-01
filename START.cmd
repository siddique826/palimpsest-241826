@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24 or add a portable Node 24 directory to PATH.
 pause
 exit /b 1
)
if not exist node_modules\.bin\vite.cmd call npm ci --no-fund --no-audit
if not exist node_modules\.bin\vite.cmd goto end
call npm run build
if errorlevel 1 goto end
echo Open http://127.0.0.1:3000/#/lab?id=demo
if not exist .env node scripts/setup.cjs
call npm start
:end
pause
