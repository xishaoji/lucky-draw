# 年会签到抽奖 · Windows 一键安装
# 用法：在项目文件夹里右键「在终端中打开」，执行：
#   powershell -ExecutionPolicy Bypass -File .\install.ps1
# 做的事：检查 Node.js（没有就从官方渠道安装）→ 安装依赖 → 生成 config.json → 启动
$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot
$NeedMajor = 18

function Get-NodeMajor {
  try { return [int]((node -p "process.versions.node.split('.')[0]") 2>$null) } catch { return 0 }
}
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

Write-Host '== 1/4 检查 Node.js'
if ((Get-NodeMajor) -lt $NeedMajor) {
  Write-Host "   没有找到 Node.js $NeedMajor+，准备从官方渠道安装 LTS 版本" -ForegroundColor Yellow
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
  } else {
    # 没有 winget：直接下载 nodejs.org 官方 MSI 安装包
    $rel = (Invoke-RestMethod 'https://nodejs.org/dist/index.json') | Where-Object { $_.lts } | Select-Object -First 1
    $arch = if ([Environment]::Is64BitOperatingSystem) { 'x64' } else { 'x86' }
    $msi = Join-Path $env:TEMP "node-$($rel.version)-$arch.msi"
    Write-Host "   下载 nodejs.org 官方安装包 $($rel.version) …"
    Invoke-WebRequest "https://nodejs.org/dist/$($rel.version)/node-$($rel.version)-$arch.msi" -OutFile $msi
    Start-Process msiexec.exe -ArgumentList '/i', "`"$msi`"", '/passive' -Wait
  }
  Refresh-Path
}
if ((Get-NodeMajor) -lt $NeedMajor) {
  Write-Host '   Node.js 安装后需要重新打开终端，请关掉这个窗口再运行一次本脚本。' -ForegroundColor Yellow
  Write-Host '   如果还是不行，请到 https://nodejs.org 手动下载安装 LTS 版本。'
  exit 1
}
Write-Host "   node $(node -v) · npm $(npm -v)" -ForegroundColor Green

Write-Host '== 2/4 安装依赖'
npm install --omit=dev --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'npm install 失败' }

Write-Host '== 3/4 生成配置'
if (Test-Path 'config.json') {
  Write-Host '   已有 config.json，保持不变'
} else {
  $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'.ToCharArray()
  $pass = -join (1..10 | ForEach-Object { $chars | Get-Random })
  $cfg = Get-Content 'config.example.json' -Raw -Encoding UTF8 | ConvertFrom-Json
  $cfg.adminPassword = $pass; $cfg.publicUrl = ''
  [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'config.json'), ($cfg | ConvertTo-Json -Depth 5), (New-Object Text.UTF8Encoding $false))
  Write-Host "   已生成 config.json，后台口令：$pass （可随时在 config.json 里改）" -ForegroundColor Green
}

Write-Host '== 4/4 完成'
Write-Host '   现在是本机 / 局域网模式：手机和电脑连同一个 Wi-Fi 就能扫码签到。' -ForegroundColor Yellow
Write-Host '   第一次启动时 Windows 防火墙可能弹窗，请勾选「专用网络」并允许，否则手机连不上。' -ForegroundColor Yellow
Write-Host '   想让外网访问、或用微信 / 企业微信 / 飞书 / 钉钉授权签到，需要 https 域名，见 README「部署到服务器」。'
$ans = Read-Host '现在启动吗？[Y/n]'
if ($ans -match '^[nN]') { Write-Host '以后双击 start.bat 或在这个目录运行 npm start 即可启动。' } else { npm start }
