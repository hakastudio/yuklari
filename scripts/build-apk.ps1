# Build Android APK (arm64-v8a, armeabi-v7a, universal) untuk yuklari
param(
  [ValidateSet('release', 'debug')]
  [string]$Variant = 'release'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$jdk21 = Get-ChildItem "C:\Program Files\Microsoft\jdk-21*" -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
if ($jdk21) {
  $env:JAVA_HOME = $jdk21.FullName
  $env:Path = "$($env:JAVA_HOME)\bin;$env:Path"
} elseif (-not $env:JAVA_HOME) {
  $jdk = Get-ChildItem "C:\Program Files\Microsoft\jdk-*" -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
  if ($jdk) {
    $env:JAVA_HOME = $jdk.FullName
    $env:Path = "$($env:JAVA_HOME)\bin;$env:Path"
  }
}

if (-not $env:ANDROID_HOME) {
  foreach ($sdkPath in @("C:\Android\Sdk", "$env:LOCALAPPDATA\Android\Sdk")) {
    if (Test-Path $sdkPath) {
      $env:ANDROID_HOME = $sdkPath
      $env:ANDROID_SDK_ROOT = $sdkPath
      break
    }
  }
}

Write-Host '[1/4] Membangun web bundle Vite (dist/)...'
deno task build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '[2/4] Menyinkronkan aset web ke proyek Capacitor Android...'
deno run -A npm:@capacitor/cli sync android
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$ksPath = Join-Path $root 'android\app\yuklari-release.jks'
if ($Variant -eq 'release' -and -not (Test-Path $ksPath)) {
  Write-Host '[3/4] Membuat keystore penandatanganan lokal yuklari-release.jks...'
  & keytool -genkeypair -v -keystore $ksPath -storepass yuklari2026 -alias yuklari -keypass yuklari2026 -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=yuklari, OU=Mobile, O=hakastudio, L=Bandar Lampung, S=Lampung, C=ID" | Out-Null
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "[4/4] Mengompilasi Android APK ($Variant + ABI splits) & AAB dengan Gradle..."
$gradleFile = Get-Content "$root\android\app\build.gradle" -Raw
$verMatch = [regex]::Match($gradleFile, 'versionName\s+"([^"]+)"')
$appVer = if ($verMatch.Success) { $verMatch.Groups[1].Value } else { '1.1.0' }

Set-Location "$root\android"
$tasks = if ($Variant -eq 'release') { @('assembleRelease', 'bundleRelease') } else { @('assembleDebug') }
.\gradlew.bat @tasks --no-daemon
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$destDir = Join-Path $root 'release-apk'
New-Item -ItemType Directory -Force -Path $destDir | Out-Null

$outDir = Join-Path "$root\android\app\build\outputs\apk" $Variant
Get-ChildItem $outDir -Filter "*.apk" | ForEach-Object {
  $arch = if ($_.Name -match 'arm64-v8a') { 'arm64-v8a' }
          elseif ($_.Name -match 'armeabi-v7a') { 'armeabi-v7a' }
          elseif ($_.Name -match 'universal') { 'universal' }
          else { $Variant }
  $destFile = Join-Path $destDir "yuklari-v$appVer-$arch.apk"
  Copy-Item $_.FullName $destFile -Force
  $mb = [Math]::Round((Get-Item $destFile).Length / 1MB, 2)
  Write-Host "Siap: $destFile ($mb MB)"
}

if ($Variant -eq 'release') {
  $aabSrc = Join-Path "$root\android\app\build\outputs\bundle\release" 'app-release.aab'
  if (Test-Path $aabSrc) {
    $aabDest = Join-Path $destDir "yuklari-v$appVer-playstore.aab"
    Copy-Item $aabSrc $aabDest -Force
    $mb = [Math]::Round((Get-Item $aabDest).Length / 1MB, 2)
    Write-Host "Siap Play Store AAB: $aabDest ($mb MB)"
  }
}
