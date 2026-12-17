# Builds the Posture Check desktop app (Windows) from a prebuilt Electron
# release (no Node or npm needed), and with -Install installs it for this user.
#   powershell -ExecutionPolicy Bypass -File tools\build_desktop.ps1 -Install
param([switch]$Install)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest is very slow with the progress bar

$ElectronVersion = '45.6.1'
$ElectronSha256  = 'e7677a96d51a3c6f4eb6b3d9fc68600f50720e31b9d9ce2f5afab1bbe091348d'  # from the release's SHASUMS256.txt
$RceditVersion   = '2.0.0'
$RceditSha256    = '3e7801db1a5edbec91b49a24a094aad776cb4515488ea5a4ca2289c400eade2a'
$Name = 'Posture Check'

$root  = Split-Path -Parent $PSScriptRoot
$cache = Join-Path $root 'build\cache'
$out   = Join-Path $root "build\$Name"
New-Item -ItemType Directory -Force $cache | Out-Null

function Get-Verified($url, $file, $sha) {
  $path = Join-Path $cache $file
  if (-not (Test-Path $path) -or (Get-FileHash $path -Algorithm SHA256).Hash -ne $sha) {
    Write-Host "Downloading $file"
    Invoke-WebRequest $url -OutFile "$path.part" -UseBasicParsing
    $got = (Get-FileHash "$path.part" -Algorithm SHA256).Hash
    if ($got -ne $sha) { Remove-Item "$path.part"; throw "Checksum mismatch for $file (got $got)" }
    Move-Item -Force "$path.part" $path
  }
  $path
}

$zip    = Get-Verified "https://github.com/electron/electron/releases/download/v$ElectronVersion/electron-v$ElectronVersion-win32-x64.zip" "electron-v$ElectronVersion-win32-x64.zip" $ElectronSha256
$rcedit = Get-Verified "https://github.com/electron/rcedit/releases/download/v$RceditVersion/rcedit-x64.exe" "rcedit-$RceditVersion-x64.exe" $RceditSha256

Write-Host "Building $out"
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
Expand-Archive $zip $out
$exe = Join-Path $out "$Name.exe"
Rename-Item (Join-Path $out 'electron.exe') "$Name.exe"
Remove-Item (Join-Path $out 'resources\default_app.asar')
Get-ChildItem (Join-Path $out 'locales') -Exclude 'en-US.pak' | Remove-Item   # the app is English only; saves ~40 MB

$app = Join-Path $out 'resources\app'
New-Item -ItemType Directory $app | Out-Null
Copy-Item (Join-Path $root 'index.html'), (Join-Path $root 'voices.js') $app
Copy-Item (Join-Path $root 'desktop\*') $app -Exclude 'uninstall.ps1', 'mac.js', 'icon.icns', 'trayTemplate*'   # the last three are for the Mac app
Copy-Item (Join-Path $root 'desktop\uninstall.ps1') $out

$ver = (Get-Content (Join-Path $root 'desktop\package.json') -Raw | ConvertFrom-Json).version
& $rcedit $exe --set-icon (Join-Path $root 'desktop\icon.ico') `
  --set-version-string ProductName $Name --set-version-string FileDescription $Name `
  --set-version-string OriginalFilename "$Name.exe" --set-version-string InternalName $Name `
  --set-file-version $ver --set-product-version $ver
if ($LASTEXITCODE) { throw "rcedit failed ($LASTEXITCODE)" }
Write-Host "Built: $exe"

if (-not $Install) { return }

# Install for this user: no admin rights needed.
$dest = Join-Path $env:LOCALAPPDATA "Programs\$Name"
# Move the old version aside in one step before deleting it: while any part of it is still
# running the move fails and leaves it whole, so try again for up to 15 seconds.
$old = "$dest.old"
if (Test-Path $old) { Remove-Item -Recurse -Force $old }
for ($try = 1; ; $try++) {
  Get-Process -Name $Name -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 800
  if (-not (Test-Path $dest)) { break }
  try { [IO.Directory]::Move($dest, $old); break }
  catch { if ($try -ge 18) { throw "Couldn't replace $dest because it is still in use. Nothing was changed; quit $Name and try again." } }
}
New-Item -ItemType Directory -Force (Split-Path $dest) | Out-Null
Copy-Item -Recurse $out $dest
$destExe = Join-Path $dest "$Name.exe"
Start-Process $destExe '--install' -Wait   # writes the Start menu and desktop shortcuts

# Listed in Settings > Apps > Installed apps, with Uninstall.
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\PostureCheck'
New-Item -Force $key | Out-Null
$size = [int]((Get-ChildItem -Recurse $dest | Measure-Object Length -Sum).Sum / 1KB)
@{ DisplayName = $Name; DisplayVersion = $ver; Publisher = $Name; DisplayIcon = "$destExe,0"; InstallLocation = $dest
   UninstallString = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$dest\uninstall.ps1`""
   NoModify = 1; NoRepair = 1; EstimatedSize = $size }.GetEnumerator() | ForEach-Object {
  $type = if ($_.Value -is [int]) { 'DWord' } else { 'String' }
  New-ItemProperty -Force -Path $key -Name $_.Key -Value $_.Value -PropertyType $type | Out-Null
}
Remove-Item -Recurse -Force $old -ErrorAction SilentlyContinue
Write-Host "Installed to $dest"
Start-Process $destExe
