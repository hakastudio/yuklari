# Build Debug APK untuk yuklari (Windows PowerShell)
param(
  [ValidateSet('debug', 'release')]
  [string]$Variant = 'debug'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host '[1/3] Membangun web bundle Vite (dist/)...'
deno task build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '[2/3] Menyinkronkan aset web ke proyek Capacitor Android...'
deno run -A npm:@capacitor/cli sync android
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[3/3] Mengompilasi Android APK ($Variant) dengan Gradle..."
Set-Location "$root\android"
$task = if ($Variant -eq 'release') { 'assembleRelease' } else { 'assembleDebug' }
.\gradlew.bat $task
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$apkRel = if ($Variant -eq 'release') {
  'app\build\outputs\apk\release\app-release-unsigned.apk'
} else {
  'app\build\outputs\apk\debug\app-debug.apk'
}
$apkFull = Join-Path "$root\android" $apkRel
if (Test-Path $apkFull) {
  $destDir = Join-Path $root 'release-apk'
  New-Item -ItemType Directory -Force -Path $destDir | Out-Null
  $destApk = Join-Path $destDir "yuklari-$Variant.apk"
  Copy-Item $apkFull $destApk -Force
  Write-Host "APK siap diinstal: $destApk"
}
