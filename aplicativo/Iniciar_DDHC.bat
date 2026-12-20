@echo off
setlocal
cd /d "%~dp0"
where.exe node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Abrindo a edicao local sem servidor.
  start "" "%~dp0DDHC_Studio_0.10.html"
  exit /b
)
node servidor.mjs --abrir
if errorlevel 1 pause


