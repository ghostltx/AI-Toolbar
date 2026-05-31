$ErrorActionPreference = "Stop"

$appName = "Minimal AI Toolbar"
$installDir = Join-Path $env:LOCALAPPDATA $appName
$payloadZip = Join-Path $PSScriptRoot "Minimal-AI-Toolbar-win-unpacked.zip"
$desktopShortcut = Join-Path ([Environment]::GetFolderPath("Desktop")) "$appName.lnk"
$startMenuDir = Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs"
$startMenuShortcut = Join-Path $startMenuDir "$appName.lnk"

if (!(Test-Path $payloadZip)) {
  throw "Payload not found: $payloadZip"
}

if (Test-Path $installDir) {
  $backup = "$installDir.old"
  if (Test-Path $backup) {
    Remove-Item -LiteralPath $backup -Force
  }
  Rename-Item -LiteralPath $installDir -NewName "$appName.old" -Force
}

New-Item -ItemType Directory -Force -Path $installDir | Out-Null
Expand-Archive -LiteralPath $payloadZip -DestinationPath $installDir -Force

$exePath = Join-Path $installDir "$appName.exe"
if (!(Test-Path $exePath)) {
  throw "Executable not found after install: $exePath"
}

$shell = New-Object -ComObject WScript.Shell
foreach ($shortcutPath in @($desktopShortcut, $startMenuShortcut)) {
  $shortcut = $shell.CreateShortcut($shortcutPath)
  $shortcut.TargetPath = $exePath
  $shortcut.WorkingDirectory = $installDir
  $shortcut.IconLocation = "$exePath,0"
  $shortcut.Save()
}

Start-Process -FilePath $exePath
