@echo off
echo ==============================================================================
echo                      STARTING SAFEBUS GLOBAL SUITE
echo ==============================================================================
echo.

cd /d "C:\Users\bbfai\Desktop\School Bus Project Emly Labs"

echo [1/4] Starting Docker Infrastructure (PostgreSQL + Redis)...
docker compose -f infra/docker-compose.yml up -d
if %ERRORLEVEL% neq 0 (
    echo Error: Failed to start docker containers. Ensure Docker Desktop is running.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [2/4] Installing dependencies...
call pnpm install
if %ERRORLEVEL% neq 0 (
    echo Error: pnpm install failed.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [3/4] Seeding demo database...
cd services\api
call pnpm seed
cd ..\..

echo.
echo [4/4] Starting all applications and services in parallel...
echo.
call pnpm dev

pause
