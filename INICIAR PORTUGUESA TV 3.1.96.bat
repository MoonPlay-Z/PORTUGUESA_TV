@echo off
setlocal EnableExtensions
cd /d "%~dp0data"
set "Portug_SERVICE_PORT=8915"
set "Portug_RELAY_PORT=8795"
set "Portug_FFMPEG=%ProgramFiles%\PORTUGUESA TV PC\Tools\FFmpeg\bin\ffmpeg.exe"
if not exist "%Portug_FFMPEG%" set "Portug_FFMPEG="
if not defined Portug_FFMPEG if exist "%~dp0data\resources\app\node_modules\ffmpeg-static\ffmpeg.exe" set "Portug_FFMPEG=%~dp0data\resources\app\node_modules\ffmpeg-static\ffmpeg.exe"
if not defined Portug_FFMPEG for /f "delims=" %%F in ('where ffmpeg.exe 2^>nul') do if not defined Portug_FFMPEG set "Portug_FFMPEG=%%F"
if defined Portug_FFMPEG (
  set "Portug_FFMPEG_PATH=%Portug_FFMPEG%"
  set "FFMPEG_BIN=%Portug_FFMPEG%"
  for %%D in ("%Portug_FFMPEG%") do set "PATH=%%~dpD;%PATH%"
)
start "" "PORTUGUESA TV 3.1.96.exe"
endlocal
exit /b 0
