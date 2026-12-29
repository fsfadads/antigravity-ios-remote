#!/usr/bin/env bash
# 方案二：在 24 小时开机的 Linux VPS 上生成/部署 Antigravity 常驻节点配置
# 默认为 dry-run 预览模式；仅在显式传入 --apply 时写入用户级 systemd 服务文件。
set -euo pipefail

MODE="daemon"
TARGET_USER="${USER:-}"
AGY_PATH=""
SERVICE_NAME="antigravity-remote"
HUB_PORT="4400"
APPLY=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode)
      MODE="${2:-}"
      shift
      ;;
    --user)
      TARGET_USER="${2:-}"
      shift
      ;;
    --agy-path)
      AGY_PATH="${2:-}"
      shift
      ;;
    --service-name)
      SERVICE_NAME="${2:-}"
      shift
      ;;
    --hub-port)
      HUB_PORT="${2:-}"
      shift
      ;;
    --apply)
      APPLY=true
      ;;
    -h|--help)
      echo "用法：$0 [--mode daemon|tmux|hub] [--user 用户名] [--agy-path 路径] [--service-name 名称] [--hub-port 端口] [--apply]"
      exit 0
      ;;
    *)
      echo "错误：未知参数 $1" >&2
      exit 1
      ;;
  esac
  shift
done

if [[ "$MODE" != "daemon" && "$MODE" != "tmux" && "$MODE" != "hub" ]]; then
  echo "错误：--mode 仅支持 daemon、tmux 或 hub。" >&2
  exit 1
fi

if [[ ! "$SERVICE_NAME" =~ ^[a-zA-Z0-9_-]+$ ]]; then
  echo "错误：--service-name 只能包含字母、数字、下划线或连字符。" >&2
  exit 1
fi

if [[ ! "$HUB_PORT" =~ ^[0-9]+$ ]] || (( HUB_PORT < 1 || HUB_PORT > 65535 )); then
  echo "错误：--hub-port 必须是 1 到 65535 之间的整数。" >&2
  exit 1
fi

if [[ -z "$TARGET_USER" ]]; then
  echo "错误：未能确定用户名，请通过 --user 指定。" >&2
  exit 1
fi

if [[ ! "$TARGET_USER" =~ ^[a-zA-Z0-9_.-]+$ ]]; then
  echo "错误：--user 包含非法字符。" >&2
  exit 1
fi

if [[ -z "$AGY_PATH" ]]; then
  if command -v agy >/dev/null 2>&1; then
    AGY_PATH="$(command -v agy)"
  else
    AGY_PATH="\$HOME/.local/bin/agy"
    echo "提示：当前 PATH 未检测到 agy，临时使用占位路径 ${AGY_PATH}。"
    echo "官方 Linux 安装命令：curl -fsSL https://antigravity.google/cli/install.sh | bash"
    echo "安装后请先交互式运行一次 agy 完成 Google 账号登录缓存。"
    echo ""
  fi
fi

if [[ "$AGY_PATH" == *$'\n'* || "$AGY_PATH" == *$'\r'* ]]; then
  echo "错误：--agy-path 不得包含换行符。" >&2
  exit 1
fi

if [[ "$MODE" == "daemon" ]]; then
  UNIT_CONTENT="[Unit]
Description=Google Antigravity Remote Control Daemon
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=${AGY_PATH} remote-control start
Restart=always
RestartSec=10
Environment=HOME=%h
Environment=PATH=%h/.local/bin:/usr/local/bin:/usr/bin:/bin

[Install]
WantedBy=default.target"

  echo "==> 模式：systemd 用户级守护服务（${SERVICE_NAME}.service）"
  echo "--- 服务文件内容 ---"
  echo "$UNIT_CONTENT"
  echo "--- 结束 ---"
  echo ""

  if [[ "$APPLY" == true ]]; then
    if ! command -v agy >/dev/null 2>&1 && [[ ! -x "$AGY_PATH" ]]; then
      echo "错误：未找到可执行文件 ${AGY_PATH}，无法启用服务。" >&2
      exit 1
    fi
    UNIT_DIR="${HOME}/.config/systemd/user"
    UNIT_FILE="${UNIT_DIR}/${SERVICE_NAME}.service"
    mkdir -p "$UNIT_DIR"
    printf '%s\n' "$UNIT_CONTENT" > "$UNIT_FILE"
    echo "已写入：${UNIT_FILE}"
    echo "请确认已完成 agy 首次登录后，手动执行以下命令启用："
    echo "  systemctl --user daemon-reload"
    echo "  systemctl --user enable --now ${SERVICE_NAME}.service"
    echo "  systemctl --user status ${SERVICE_NAME}.service"
    echo "  sudo loginctl enable-linger ${TARGET_USER}"
  else
    echo "当前为预览模式（未修改系统）。如需写入文件，请补充参数 --apply。"
  fi
elif [[ "$MODE" == "tmux" ]]; then
  echo "==> 模式：tmux 交互式常驻会话"
  echo "1. 创建会话：tmux new -s ${SERVICE_NAME}"
  echo "2. 启动远程控制：${AGY_PATH} --remote-control"
  echo "3. 后台脱离：按 Ctrl+B 然后按 D"
  echo "4. 重新进入：tmux attach -t ${SERVICE_NAME}"
else
  echo "==> 模式：agy --hub 本地 Web 工作区（默认端口 4400，请勿直接暴露公网）"
  echo "1. 在 VPS 启动：${AGY_PATH} --hub"
  echo "2. 在你的设备建立 SSH 隧道："
  echo "   ssh -N -L ${HUB_PORT}:127.0.0.1:4400 -- ${TARGET_USER}@<你的VPS地址>"
  echo "3. 浏览器打开：http://localhost:${HUB_PORT}"
fi
