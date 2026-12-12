@echo off
setlocal DisableDelayedExpansion
set "signTool=%ORBIT_HARNESS_DESKTOP_WINDOWS_SIGNTOOL%"
set "certificateFile=%ORBIT_HARNESS_DESKTOP_WINDOWS_CER_FILE%"
set "tokenPin=%ORBIT_HARNESS_DESKTOP_WINDOWS_TOKEN_PIN%"
set "keyContainer=%ORBIT_HARNESS_DESKTOP_WINDOWS_KEY_CONTAINER%"
set "targetFile=%ORBIT_HARNESS_DESKTOP_WINDOWS_SIGN_TARGET%"
set "appendSignature="
if "%ORBIT_HARNESS_DESKTOP_WINDOWS_SIGN_APPEND%"=="1" set "appendSignature=/as"
set "ORBIT_HARNESS_DESKTOP_WINDOWS_SIGNTOOL="
set "ORBIT_HARNESS_DESKTOP_WINDOWS_CER_FILE="
set "ORBIT_HARNESS_DESKTOP_WINDOWS_TOKEN_PIN="
set "ORBIT_HARNESS_DESKTOP_WINDOWS_KEY_CONTAINER="
set "ORBIT_HARNESS_DESKTOP_WINDOWS_SIGN_TARGET="
set "ORBIT_HARNESS_DESKTOP_WINDOWS_SIGN_APPEND="
set "signTool=" & set "certificateFile=" & set "tokenPin=" & set "keyContainer=" & set "targetFile=" & set "appendSignature=" & "%signTool%" sign /v /fd sha256 /f "%certificateFile%" /kc "[{{%tokenPin%}}]=%keyContainer%" /csp "eToken Base Cryptographic Provider" %appendSignature% "%targetFile%"
exit /b %errorlevel%
