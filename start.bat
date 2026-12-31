@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules (
  powershell -ExecutionPolicy Bypass -File "%~dp0install.ps1"
) else (
  npm start
)
pause
