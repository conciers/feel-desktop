@echo off
title Feel publisher
cd /d "%~dp0"
if not exist "publisher.mjs" goto unzip
where node >nul 2>nul
if errorlevel 1 goto nonode
node publisher.mjs remove
goto end
:unzip
echo Unzip the file first: right-click the zip, choose Extract All, then open this file in the new folder.
goto end
:nonode
echo Node.js is missing. Install the LTS version from the page that opens, then run this again.
start "" https://nodejs.org/en/download
:end
echo.
pause
