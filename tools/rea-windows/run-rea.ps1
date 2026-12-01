# 用 REA 对 AlecaFrame 扩展做静态分析，产出可直接回传的 JSON。
# 前提：Node >= 22.23.4（推荐 22.23.5+），首次运行会 npx 下载 rea-agents。
# 用法：
#   powershell -ExecutionPolicy Bypass -File .\run-rea.ps1 -Zip C:\Users\you\Desktop\alecaframe-ext-1.2.3.zip
param(
    [Parameter(Mandatory = $true)][string]$Zip,
    [string]$WorkDir = (Join-Path $env:USERPROFILE 'rea-work')
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $Zip)) { Write-Host "找不到 zip：$Zip" -ForegroundColor Red; exit 2 }

# 1) Node 版本检查
$nodeOk = $false
try {
    $raw = (& node -v) 2>$null
    if ($raw) {
        $v = [version]($raw.TrimStart('v'))
        $nodeOk = ($v -ge [version]'22.23.4')
        Write-Host "Node: $raw"
        if (-not $nodeOk) {
            Write-Host "Node 版本过低：REA 要求 >= 22.23.4（或 24.22.1+ / 26.12.1+）。请先升级：winget install OpenJS.NodeJS.LTS" -ForegroundColor Red
        }
    }
} catch { }
if (-not $nodeOk) { Write-Host "没有可用的 Node，先装：https://nodejs.org/ （LTS 22.23.5 或更高）" -ForegroundColor Red; exit 3 }

# 2) 解包
$app = Join-Path $WorkDir 'app'
if (Test-Path -LiteralPath $app) { Remove-Item -LiteralPath $app -Recurse -Force }
New-Item -ItemType Directory -Force -Path $app | Out-Null
Write-Host "解包到：$app"
Expand-Archive -LiteralPath $Zip -DestinationPath $app -Force

$manifest = Join-Path $app 'manifest.json'
if (-not (Test-Path $manifest)) { Write-Host "警告：解包里没有 manifest.json，REA 可能识别不出应用结构。" -ForegroundColor Yellow }

$out = Join-Path $WorkDir 'rea-out'
New-Item -ItemType Directory -Force -Path $out | Out-Null

# 3) 环境自检（缺二进制引擎不影响 JS 分析，只做记录）
Write-Host ""
Write-Host "=== rea doctor ===" -ForegroundColor Cyan
& npx -y rea-agents@latest doctor 2>&1 | Tee-Object -FilePath (Join-Path $out 'doctor.txt')

# 4) 静态重建
Write-Host ""
Write-Host "=== analyze-javascript-application ===" -ForegroundColor Cyan
$evidence = Join-Path $out 'alecaframe-evidence.json'
& npx -y rea-agents@latest analyze-javascript-application $app --detail summary --evidence_output $evidence 2>&1 |
    Tee-Object -FilePath (Join-Path $out 'analyze.txt')

# 5) 顺手做一次发布面审计
Write-Host ""
Write-Host "=== audit-release-exposure ===" -ForegroundColor Cyan
& npx -y rea-agents@latest audit-release-exposure $app 2>&1 |
    Tee-Object -FilePath (Join-Path $out 'exposure.txt')

# 6) 打包结果
$zipOut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'voidlens-rea-out.zip'
if (Test-Path -LiteralPath $zipOut) { Remove-Item -LiteralPath $zipOut -Force }
Compress-Archive -Path (Join-Path $out '*') -DestinationPath $zipOut -Force

Write-Host ""
Write-Host "完成。结果目录：$out" -ForegroundColor Green
Write-Host "回传这个文件即可：$zipOut" -ForegroundColor Green
Write-Host "注意：只回传 rea-out（分析结果），不要把 Overwolf 扩展原包或账号相关文件发出来。"
