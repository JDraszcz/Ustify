@echo off
chcp 65001 >nul
title Installation de Ustify
set "URL=https://ustify-a27ea.web.app/"
set "NAME=Ustify"
set "DIR=%LocalAppData%\Ustify"

:: Localise Chrome / Edge
set "BROWSER="
for %%B in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%LocalAppData%\Microsoft\Edge\Application\msedge.exe") do (
  if exist %%B set "BROWSER=%%~B"
)
if not defined BROWSER (
  echo Chrome ou Edge est requis. Ouvrez %URL% dans votre navigateur.
  start "" "%URL%"
  pause
  exit /b
)

:: Dossier d'installation avec l'icone Ustify
if not exist "%DIR%" mkdir "%DIR%"
copy /Y "%~dp0ustify.ico" "%DIR%\ustify.ico" >nul 2>nul

:: Raccourci Bureau "Ustify" (mode application, icone Ustify)
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\%NAME%.lnk'); $s.TargetPath = '%BROWSER%'; $s.Arguments = '--app=%URL% --window-size=1280,800'; $s.Icon = '%DIR%\ustify.ico'; $s.WindowStyle = 1; $s.Save()"

:: Raccourci menu Demarrer "Ustify" (Programs + racine) -> indexe par la recherche Windows
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; foreach ($p in @([Environment]::GetFolderPath('StartMenu') + '\Programs\%NAME%.lnk', [Environment]::GetFolderPath('StartMenu') + '\%NAME%.lnk')) { $s = $ws.CreateShortcut($p); $s.TargetPath = '%BROWSER%'; $s.Arguments = '--app=%URL% --window-size=1280,800'; $s.Icon = '%DIR%\ustify.ico'; $s.WindowStyle = 1; $s.Save() }"

:: Entree registre "Applications et fonctionnalites" : Ustify desinstostrable et recherchable
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\%NAME%" /v DisplayName /t REG_SZ /d "%NAME%" /f >nul
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\%NAME%" /v DisplayIcon /t REG_SZ /d "%DIR%\ustify.ico" /f >nul
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\%NAME%" /v UninstallString /t REG_SZ /d "cmd /c del \"%UserProfile%\Desktop\%NAME%.lnk\" & reg delete \"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\%NAME%\" /f" /f >nul
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\%NAME%" /v DisplayVersion /t REG_SZ /d "1.0" /f >nul
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\%NAME%" /v Publisher /t REG_SZ /d "Ustify" /f >nul

echo.
echo %NAME% est installe : recherchez "%NAME%" dans le menu Demarrer Windows.
echo L'application se met a jour automatiquement (derniere version en ligne).
start "" "%BROWSER%" --app="%URL%" --window-size=1280,800
pause
