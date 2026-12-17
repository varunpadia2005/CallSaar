@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\pythonw.exe" (
  echo Set up the Python environment described in README.md first.
  pause
  exit /b 1
)
start "" ".venv\Scripts\pythonw.exe" "server\windows_recorder.py"
