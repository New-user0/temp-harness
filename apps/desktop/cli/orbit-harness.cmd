@echo off
setlocal DisableDelayedExpansion
set "ELECTRON_RUN_AS_NODE=1"
"%~dp0..\..\..\..\Orbit.exe" --expose-internals "%~dp0..\..\..\app.asar\orbit\node_modules\@orbit\desktop-host\lib\cli.js" %*
exit /b %errorlevel%
