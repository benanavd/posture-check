# Removes the Posture Check desktop app: shortcuts, start-at-login entry,
# installed files, its settings and the Installed apps entry.
$ErrorActionPreference = 'Continue'
$Name = 'Posture Check'
$dest = Join-Path $env:LOCALAPPDATA "Programs\$Name"
$exe  = Join-Path $dest "$Name.exe"

Get-Process -Name $Name -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 800
if (Test-Path $exe) { Start-Process $exe '--uninstall' -Wait }   # shortcuts and start-at-login
Remove-Item -Recurse -Force (Join-Path $env:APPDATA $Name) -ErrorAction SilentlyContinue  # settings, calibration, cache
Remove-Item -Force 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\PostureCheck' -ErrorAction SilentlyContinue
# This script may be running from $dest, so delete the folder once it has exited.
Start-Process cmd.exe -WindowStyle Hidden -ArgumentList '/c', "timeout /t 2 /nobreak >nul & rmdir /s /q `"$dest`""
Write-Host "$Name has been removed."
