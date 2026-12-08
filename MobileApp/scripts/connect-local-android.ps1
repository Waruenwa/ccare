param([string]$DeviceId)
$ErrorActionPreference = 'Stop'
$propertiesPath = Join-Path $PSScriptRoot '../android/local.properties'
$sdkSetting = Get-Content -LiteralPath $propertiesPath | Where-Object { $_ -match '^sdk\.dir=' } | Select-Object -First 1
if (!$sdkSetting) { throw 'Android SDK is missing from android/local.properties' }
$sdkPath = ($sdkSetting -replace '^sdk\.dir=', '').Replace('\\', '\').Replace('\:', ':')
$adbPath = Join-Path $sdkPath 'platform-tools/adb.exe'
if (!(Test-Path -LiteralPath $adbPath)) { throw 'adb.exe was not found in the Android SDK' }
if (!$DeviceId) {
  $devices = @(& $adbPath devices | Where-Object { $_ -match '^\S+\s+device\s*$' } | ForEach-Object { ($_ -split '\s+')[0] })
  if ($devices.Count -ne 1) { throw 'Connect exactly one Android device, or pass -DeviceId.' }
  $DeviceId = $devices[0]
}
foreach ($port in @(5700)) {
  & $adbPath -s $DeviceId reverse "tcp:$port" "tcp:$port"
  if ($LASTEXITCODE -ne 0) { throw "Could not connect USB port $port" }
}
Write-Output 'ARMA USB local chat ready: Chat 5700; login and other data use the normal API'
