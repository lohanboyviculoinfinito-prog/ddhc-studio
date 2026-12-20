@echo off
setlocal
cd /d "%~dp0"
where.exe node >nul 2>nul
if errorlevel 1 (
 echo Para o Gemini via API, instale Node.js 20 ou superior.
 echo O HTML portatil tambem oferece Gemini na guia.
 pause
 exit /b 1
)
echo DDHC ^| Gemini 3.1 Flash-Lite
echo Confirme no Google AI Studio que a chave pertence a um projeto Free Tier.
echo Nao use uma chave com faturamento ativado. O plano gratuito pode usar o
echo conteudo para melhorar produtos. Nao envie material confidencial.
choice /C SN /N /M "Projeto gratuito, sem faturamento? [S/N] "
if errorlevel 2 exit /b
if not "%errorlevel%"=="1" exit /b
set "DDHC_GEMINI_FREE=1"
powershell.exe -NoProfile -Command "$s = Read-Host 'Chave do Gemini (oculta, somente nesta sessao)' -AsSecureString; try { $env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new('', $s).Password.Trim(); if (-not $env:GEMINI_API_KEY) { Write-Host 'Chave ausente.'; exit 1 }; node servidor.mjs --abrir; exit $LASTEXITCODE } finally { Remove-Item Env:GEMINI_API_KEY -ErrorAction SilentlyContinue; $s.Dispose() }"
if errorlevel 1 pause

