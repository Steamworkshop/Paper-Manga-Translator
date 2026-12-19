@echo off
setlocal
cd /d "%~dp0"
set "ELECTRON_RUN_AS_NODE="
set "NODE=.runtime\node-v26.13.0-win-x64\node.exe"
if exist "%NODE%" if /i not "%~1"=="--repair" goto run
echo Installing Paper for Windows x64. Allow 10 GB free space.
if not exist .runtime\cache mkdir .runtime\cache
if exist .runtime\cache\node.zip goto verify
curl.exe -fL --proto "=https" --proto-redir "=https" --retry 3 -o .runtime\cache\node.zip.part https://nodejs.org/dist/v26.13.0/node-v26.13.0-win-x64.zip
if errorlevel 1 goto fail
move /y .runtime\cache\node.zip.part .runtime\cache\node.zip >nul
:verify
certutil.exe -hashfile .runtime\cache\node.zip SHA256 | findstr.exe /i dcc60d59a0746999f99064a01c020445d54d84228c691cdbf25b49ac3b59150a >nul
if errorlevel 1 (
 echo Invalid Node archive. Move .runtime\cache\node.zip aside and retry.
 goto fail
)
tar.exe -xf .runtime\cache\node.zip -C .runtime
if errorlevel 1 goto fail
:run
"%NODE%" setup.cjs %*
if not errorlevel 1 exit /b 0
:fail
echo Setup failed. Check the error above and retry.
if /i not "%~1"=="--check" pause
exit /b 1
