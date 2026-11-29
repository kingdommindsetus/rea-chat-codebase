@echo off
rem Double-click to open REA Chat. The first time it also installs and builds the app.
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0Launch-REAChat.ps1"
