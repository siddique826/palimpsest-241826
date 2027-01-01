@echo off
setlocal
cd /d "%~dp0"
docker info >nul 2>&1
if errorlevel 1 (
 echo Start Docker Desktop with Linux containers.
 pause
 exit /b 1
)
if not exist .env node scripts/setup.cjs
if errorlevel 1 goto end
docker compose config --quiet
if errorlevel 1 goto end
docker build -t palimpsest:local .
if errorlevel 1 goto end
docker compose up --no-build -d --wait
if errorlevel 1 goto end
docker compose ps
echo App http://127.0.0.1:8080/ - use the private .env passwords
:end
pause
