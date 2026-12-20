@echo off
setlocal
cd /d "%~dp0"
where.exe node >nul 2>nul
if errorlevel 1 (
  echo Instale Node.js 20 ou superior para usar o servidor local.
  pause
  exit /b 1
)
powershell.exe -NoProfile -Command "$s = Read-Host 'Chave OpenRouter (oculta nesta sessao)' -AsSecureString; try { $env:OPENROUTER_API_KEY = [System.Net.NetworkCredential]::new('', $s).Password; node servidor.mjs --abrir } finally { Remove-Item Env:OPENROUTER_API_KEY -ErrorAction SilentlyContinue; $s.Dispose() }"
if errorlevel 1 pause

