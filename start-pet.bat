@echo off
setlocal
rem Starts the desktop pet. Close the window to stop her.
set "ROOT=%~dp0"
set "ELECTRON=%ROOT%node_modules\.pnpm\electron@43.8.4_supports-color@10.2.2\node_modules\electron\dist\electron.exe"

if not exist "%ELECTRON%" goto noelectron

rem Pick a debug port nothing holds, so tooling never attaches to a stale window.
set "PORT=9400"
:pickport
netstat -ano -p TCP | findstr /R /C:":%PORT% .*LISTENING" >nul
if errorlevel 1 goto launch
set /a PORT=%PORT%+1
if %PORT% GTR 9420 goto launch
goto pickport

:launch
rem A heap cap on --js-flags stalls the main process, so do not pass one.
set "ELECTRON_RUN_AS_NODE="
rem The GPU draws a Live2D pet; --disable-gpu rasterised every frame on the CPU and pinned a core.
start "" "%ELECTRON%" "%ROOT%apps\stage-tamagotchi" --no-sandbox --remote-debugging-port=%PORT%
echo Started on debug port %PORT%. Close the pet window to stop it.
exit /b 0

:noelectron
echo electron.exe not found: "%ELECTRON%"
echo Run "pnpm install" in this folder first.
pause
exit /b 1
