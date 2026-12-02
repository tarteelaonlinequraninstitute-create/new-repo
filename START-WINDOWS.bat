@echo off
title Tarteela website
where node >nul 2>nul || (echo Node.js is not installed. Install the LTS version from https://nodejs.org then run this file again. & pause & exit /b)
set ADMIN_PASSWORD=admin12345
node build.mjs
start "" http://localhost:3000
echo.
echo Site running at http://localhost:3000   (admin: /admin/  password: admin12345)
echo Keep this window open. Press Ctrl+C to stop.
node server.mjs
pause
