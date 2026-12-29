<#
.SYNOPSIS
方案一：检查本地项目是否满足 Google Antigravity Remote Agents 迁移条件，并可选生成环境初始化模板。
#>
param(
    [string]$ProjectPath = ".",
    [switch]$WriteEnvSetup,
    [switch]$Force
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $ProjectPath -PathType Container)) {
    throw "错误：目录不存在 -> $ProjectPath"
}

$resolvedDir = (Resolve-Path -LiteralPath $ProjectPath).Path
$gitCmd = Get-Command git -ErrorAction SilentlyContinue
if (-not $gitCmd) {
    throw "错误：未检测到 git，请先安装 git 后重试。"
}

Write-Output "==> 检查目录：$resolvedDir"

Push-Location -LiteralPath $resolvedDir
try {
    $isRepo = & git rev-parse --is-inside-work-tree 2>$null
    if ($LASTEXITCODE -ne 0 -or $isRepo -ne "true") {
        Write-Output "状态：当前目录尚未初始化 Git 仓库。"
        Write-Output "建议命令："
        Write-Output "  git init"
        Write-Output "  git remote add origin <你的 GitHub 仓库地址>"
    }
    else {
        $branch = & git branch --show-current
        if ($LASTEXITCODE -ne 0) {
            throw "读取当前 Git 分支失败。"
        }
        Write-Output ("当前分支：" + ($(if ($branch) { $branch } else { "（分离头指针）" })))

        $remoteUrl = & git remote get-url origin 2>$null
        if ($LASTEXITCODE -eq 0 -and $remoteUrl) {
            Write-Output "origin 远端：$remoteUrl"
        }
        else {
            Write-Output "状态：尚未配置 origin 远端仓库。"
            Write-Output "建议命令：git remote add origin <你的 GitHub 仓库地址>"
        }

        $statusOut = & git status --short
        if ($LASTEXITCODE -ne 0) {
            throw "读取 Git 状态失败。"
        }
        if ($statusOut) {
            Write-Output "待提交改动（Remote Agents 只能看到已推送到 GitHub 的内容）："
            $statusOut | ForEach-Object { Write-Output "  $_" }
        }
        else {
            Write-Output "工作区状态：干净"
        }
    }
}
finally {
    Pop-Location
}

if ($WriteEnvSetup) {
    $templatePath = Join-Path -Path $PSScriptRoot -ChildPath "env-setup.template.sh"
    if (-not (Test-Path -LiteralPath $templatePath -PathType Leaf)) {
        throw "错误：未找到模板文件 -> $templatePath"
    }
    $targetDir = Join-Path -Path $resolvedDir -ChildPath ".antigravity"
    $targetFile = Join-Path -Path $targetDir -ChildPath "env-setup.sh"
    if ((Test-Path -LiteralPath $targetFile -PathType Leaf) -and (-not $Force)) {
        throw "错误：$targetFile 已存在。如需覆盖请显式传入 -Force。"
    }
    New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
    Copy-Item -LiteralPath $templatePath -Destination $targetFile -Force
    Write-Output "已生成模板：$targetFile"
}

Write-Output ""
Write-Output "==> 接下来手动执行的步骤（本脚本不会自动 push 或触碰凭据）："
Write-Output "  1. 确认没有把 .env、私钥或 API Key 暂存进 Git。"
Write-Output "  2. 提交并推送代码到你的 GitHub 仓库。"
Write-Output "  3. 打开 https://antigravity.google 或 Antigravity Mobile，切换到 Remote 环境关联该仓库。"
Write-Output "  4. 或在终端执行：agy --remote-agent"
