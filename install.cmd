@echo off
cd /d "%~dp0"
set "LUCKY_DRAW_LOCAL=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ([IO.File]::ReadAllText('%~dp0install.ps1', [Text.Encoding]::UTF8))"
pause
