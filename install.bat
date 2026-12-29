@echo off
title GenerativeFlow - installation
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
set RESULT=%ERRORLEVEL%
if not defined GENERATIVEFLOW_NO_PAUSE pause
exit /b %RESULT%
