@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [GoodLib] Khong tim thay Node.js. Vui long cai Node.js 24.x truoc khi chay.
  exit /b 1
)

if not exist "node_modules" (
  echo [GoodLib] Dang cai dat cac goi phu thuoc bang npm ci...
  call npm ci
  if errorlevel 1 exit /b 1
)

call npm run start:quick
exit /b %errorlevel%
