# Build standalone EPS QRCode Printer Plugin and compile 1-click Inno Setup installer.
$ErrorActionPreference = 'Stop'

$pluginDir = Split-Path -Parent $PSScriptRoot
$csproj = Join-Path $pluginDir 'EpsQRCodePrinterPlugin.csproj'
$issFile = Join-Path $PSScriptRoot 'EpsQRCodePrinterPlugin.iss'
$bpacMsi = Join-Path $PSScriptRoot 'redist\bPAC3Client32.msi'

Write-Host '1/2 Publishing standalone win-x86 EpsQRCodePrinterPlugin.exe...' -ForegroundColor Cyan
dotnet publish $csproj -c Release -r win-x86 --self-contained true -v minimal

if (-not (Test-Path $bpacMsi)) {
  Write-Warning "Chưa tìm thấy '$bpacMsi'. Bộ cài sẽ vẫn được đóng gói nhưng không kèm Brother b-PAC Client 32-bit."
  Write-Warning "Hãy tải Brother b-PAC Client Component (32-bit) và đặt tên bPAC3Client32.msi vào thư mục installer\redist\ để gộp 1-click."
}

$isccCandidates = @(
  (Get-Command ISCC.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
  "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
  "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
  "$env:ProgramFiles\Inno Setup 6\ISCC.exe"
) | Where-Object { $_ -and (Test-Path $_) }

$iscc = $isccCandidates | Select-Object -First 1
if (-not $iscc) {
  throw 'Không tìm thấy Inno Setup 6 (ISCC.exe). Vui lòng cài Inno Setup 6 từ https://jrsoftware.org/isinfo.php rồi chạy lại.'
}

Write-Host "2/2 Building Setup_EpsQRCodePrinterPlugin.exe via $iscc..." -ForegroundColor Cyan
& $iscc $issFile

$outExe = Join-Path $PSScriptRoot 'output\Setup_EpsQRCodePrinterPlugin.exe'
$repoRoot = Split-Path -Parent (Split-Path -Parent $pluginDir)
$publicDownloadDir = Join-Path $repoRoot 'public\downloads'
if (Test-Path $publicDownloadDir) {
  Copy-Item -Force $outExe (Join-Path $publicDownloadDir 'Setup_EpsQRCodePrinterPlugin.exe')
}
Write-Host "Hoàn tất: $outExe" -ForegroundColor Green
