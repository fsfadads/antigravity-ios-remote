#!/usr/bin/env bash
# Antigravity Remote Agents 云端环境初始化模板
# 按需增删依赖安装命令，切勿在此文件硬编码 API Key 或密码。
set -euo pipefail

echo "==> 开始准备云端依赖"

if [[ -f "package-lock.json" ]]; then
  npm ci
elif [[ -f "pnpm-lock.yaml" ]]; then
  pnpm install --frozen-lockfile
elif [[ -f "package.json" ]]; then
  npm install
fi

if [[ -f "requirements.txt" ]]; then
  python3 -m pip install -r requirements.txt
elif [[ -f "pyproject.toml" ]]; then
  python3 -m pip install -e .
fi

echo "==> 环境准备完成"
