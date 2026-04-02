@echo off
title Popclout MVP
cd /d "%~dp0"
echo.
echo  ==============================
echo   POPCLOUT MVP - Starting...
echo  ==============================
echo.
echo  Opening in your browser...
echo  Press Ctrl+C to stop.
echo.
start "" http://localhost:5173
npx vite --open
