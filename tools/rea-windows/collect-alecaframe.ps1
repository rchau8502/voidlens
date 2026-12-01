# 收集已安装的 AlecaFrame（Overwolf 扩展）目录，打包到桌面。
# 用法（在 PowerShell 里）：
#   powershell -ExecutionPolicy Bypass -File .\collect-alecaframe.ps1
# 输出：%USERPROFILE%\Desktop\alecaframe-ext-<版本>.zip
param(
    [string]$ExtensionId = 'afmcagbpgggkpdkokjhjkllpegnadmkignlonpjm',
    [string]$OutDir = [Environment]::GetFolderPath('Desktop')
)

$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'Overwolf\Extensions'
$appDir = Join-Path $root $ExtensionId

if (-not (Test-Path $appDir)) {
    Write-Host "找不到 AlecaFrame 扩展目录：$appDir" -ForegroundColor Red
    Write-Host "请确认：① AlecaFrame 已通过 Overwolf 安装并至少启动过一次；② 路径在 $root 下。" -ForegroundColor Yellow
    exit 2
}

function ConvertTo-VersionOrZero([string]$name) {
    try { return [version]$name } catch { return [version]'0.0' }
}

$versions = Get-ChildItem -LiteralPath $appDir -Directory |
    Sort-Object -Property @{ Expression = { ConvertTo-VersionOrZero $_.Name } } -Descending

if (-not $versions) {
    Write-Host "目录存在但没有版本子目录：$appDir" -ForegroundColor Red
    exit 3
}

$latest = $versions[0]
$manifest = Join-Path $latest.FullName 'manifest.json'
if (-not (Test-Path $manifest)) {
    Write-Host "警告：$($latest.FullName) 里没有 manifest.json，可能不是完整的扩展包。" -ForegroundColor Yellow
}

$files = Get-ChildItem -LiteralPath $latest.FullName -Recurse -File
$sizeMb = [math]::Round((($files | Measure-Object -Property Length -Sum).Sum / 1MB), 1)
Write-Host "选中版本：$($latest.Name)（$($files.Count) 个文件，约 $sizeMb MB）"

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$zip = Join-Path $OutDir "alecaframe-ext-$($latest.Name).zip"
if (Test-Path $zip) { Remove-Item -LiteralPath $zip -Force }

Compress-Archive -Path (Join-Path $latest.FullName '*') -DestinationPath $zip -CompressionLevel Optimal
$zipMb = [math]::Round(((Get-Item -LiteralPath $zip).Length / 1MB), 1)
Write-Host ""
Write-Host "已打包：$zip（$zipMb MB）" -ForegroundColor Green
Write-Host "下一步：把 zip 拷到能跑 Node 的机器（或本机继续），执行 run-rea.ps1 -Zip `"$zip`""
