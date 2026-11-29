@echo off
setlocal
cd /d "%~dp0"
title TikTok Canli Oyunlar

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
echo  Hangi oyun acilsin?
echo.
echo    0  Oyun secme sayfasi
echo    1  Balik Tutma
echo    2  Halat Cekme
echo    3  Halay
echo    4  Dugun Konvoyu
echo    5  Cenaze Toreni
echo.
set "SECIM="
set /p "SECIM=Secim (bos = 0): "

set "OYUN="
if "%SECIM%"=="1" set "OYUN=--oyun balik-tutma"
if "%SECIM%"=="2" set "OYUN=--oyun halat-cekme"
if "%SECIM%"=="3" set "OYUN=--oyun halay"
if "%SECIM%"=="4" set "OYUN=--oyun dugun-konvoyu"
if "%SECIM%"=="5" set "OYUN=--oyun cenaze-toreni"

echo.
echo  TikTok kullanici adini yazin ve Enter'a basin.
echo  Bos birakirsaniz DEMO modu acilir.
echo.
set "KULLANICI="
set /p "KULLANICI=Kullanici adi: "

if "%KULLANICI%"=="" (
  node server.js --demo --ac %OYUN%
) else (
  node server.js "%KULLANICI%" --ac %OYUN%
)

echo.
pause
