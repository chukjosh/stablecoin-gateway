@echo off
REM Starts the Stablecoin Integration Gateway on Windows.
REM Double-click this file, then open http://localhost:8000 in your browser.
python server.py
if errorlevel 1 py server.py
pause
