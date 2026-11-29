@echo off
setlocal
cd /d "%~dp0"
title Balik Tutma

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js bulunamadi.
  echo  Lutfen https://nodejs.org adresinden Node.js 18 veya ustunu kurun,
  echo  sonra bu dosyayi tekrar calistirin.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\tiktok-live-connector" (
  echo.
  echo  Gerekli paket kuruluyor: npm install
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo  npm install basarisiz oldu. Demo modu yine de calisir.
    echo.
  )
)

echo.
echo  TikTok kullanici adini yazin ve Enter'a basin.
echo  Bos birakirsaniz DEMO modu acilir.
echo.
set "KULLANICI="
set /p "KULLANICI=Kullanici adi: "

if "%KULLANICI%"=="" (
  node server.js --demo --ac
) else (
  node server.js "%KULLANICI%" --ac
)

echo.
pause
