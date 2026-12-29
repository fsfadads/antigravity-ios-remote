#!/usr/bin/env bash
# 方案一：本地项目迁移至 Google Antigravity Remote Agents 的检查与模板生成脚本
set -euo pipefail

PROJECT_DIR="${1:-.}"
WRITE_ENV_SETUP=false
FORCE=false

shift || true
while [[ $# -gt 0 ]]; do
  case "$1" in
    --write-env-setup)
      WRITE_ENV_SETUP=true
      ;;
    --force)
      FORCE=true
      ;;
    *)
      echo "错误：未知参数 $1" >&2
      echo "用法：$0 [项目目录] [--write-env-setup] [--force]" >&2
      exit 1
      ;;
  esac
  shift
done

if [[ ! -d "$PROJECT_DIR" ]]; then
  echo "错误：目录不存在 -> $PROJECT_DIR" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE_FILE="${SCRIPT_DIR}/env-setup.template.sh"

cd "$PROJECT_DIR"
ABS_DIR="$(pwd)"

if ! command -v git >/dev/null 2>&1; then
  echo "错误：未检测到 git，请先安装 git 后重试。" >&2
  exit 1
fi

echo "==> 检查目录：$ABS_DIR"

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "状态：当前目录尚未初始化 Git 仓库。"
  echo "建议命令："
  echo "  git init"
  echo "  git remote add origin <你的 GitHub 仓库地址>"
else
  BRANCH="$(git branch --show-current)"
  echo "当前分支：${BRANCH:-（分离头指针）}"

  if git remote get-url origin >/dev/null 2>&1; then
    REMOTE_URL="$(git remote get-url origin)"
    echo "origin 远端：$REMOTE_URL"
  else
    echo "状态：尚未配置 origin 远端仓库。"
    echo "建议命令：git remote add origin <你的 GitHub 仓库地址>"
  fi

  STATUS_OUT="$(git status --short)"
  if [[ -n "$STATUS_OUT" ]]; then
    echo "待提交改动（Remote Agents 只能看到已推送到 GitHub 的内容）："
    echo "$STATUS_OUT"
  else
    echo "工作区状态：干净"
  fi
fi

if [[ "$WRITE_ENV_SETUP" == true ]]; then
  if [[ ! -f "$TEMPLATE_FILE" ]]; then
    echo "错误：未找到模板文件 $TEMPLATE_FILE" >&2
    exit 1
  fi
  TARGET_DIR="${ABS_DIR}/.antigravity"
  TARGET_FILE="${TARGET_DIR}/env-setup.sh"
  if [[ -f "$TARGET_FILE" && "$FORCE" != true ]]; then
    echo "错误：$TARGET_FILE 已存在。如需覆盖请显式传入 --force。" >&2
    exit 1
  fi
  mkdir -p "$TARGET_DIR"
  cp "$TEMPLATE_FILE" "$TARGET_FILE"
  chmod +x "$TARGET_FILE"
  echo "已生成模板：$TARGET_FILE"
fi

echo ""
echo "==> 接下来手动执行的步骤（本脚本不会自动 push 或触碰凭据）："
echo "  1. 确认没有把 .env、私钥或 API Key 暂存进 Git。"
echo "  2. 提交并推送代码到你的 GitHub 仓库。"
echo "  3. 打开 https://antigravity.google 或 Antigravity Mobile，切换到 Remote 环境关联该仓库。"
echo "  4. 或在终端执行：agy --remote-agent"
