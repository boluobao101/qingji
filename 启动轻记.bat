@echo off
setlocal
set "APP=%~dp0index.html"
set "URL=file:///%APP:\=/%"
set "BROWSER=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if not exist "%BROWSER%" set "BROWSER=C:\Program Files\Microsoft\Edge\Application\msedge.exe"
if not exist "%BROWSER%" set "BROWSER=C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist "%BROWSER%" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if exist "%BROWSER%" (
  start "" "%BROWSER%" --app="%URL%" --window-size=1280,900
) else (
  start "" "%APP%"
)
endlocal
