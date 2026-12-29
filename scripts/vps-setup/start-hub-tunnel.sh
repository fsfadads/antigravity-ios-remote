#!/usr/bin/env bash
# 建立安全的 SSH 本地端口转发，将 VPS 上的 agy --hub（127.0.0.1:4400）映射到本机
set -euo pipefail

HOST=""
LOCAL_PORT="4400"
REMOTE_PORT="4400"
DRY_RUN=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host)
      HOST="${2:-}"
      shift
      ;;
    --port)
      LOCAL_PORT="${2:-}"
      shift
      ;;
    --remote-port)
      REMOTE_PORT="${2:-}"
      shift
      ;;
    --dry-run)
      DRY_RUN=true
      ;;
    -h|--help)
      echo "用法：$0 --host user@vps [--port 本地端口] [--remote-port 远端端口] [--dry-run]"
      exit 0
      ;;
    *)
      echo "错误：未知参数 $1" >&2
      exit 1
      ;;
  esac
  shift
done

if [[ -z "$HOST" ]]; then
  echo "错误：必须通过 --host 指定 user@vps。" >&2
  exit 1
fi

if [[ "$HOST" == -* || "$HOST" =~ [[:space:]] ]]; then
  echo "错误：--host 格式无效。" >&2
  exit 1
fi

if [[ ! "$LOCAL_PORT" =~ ^[0-9]+$ ]] || (( LOCAL_PORT < 1 || LOCAL_PORT > 65535 )); then
  echo "错误：--port 必须是 1 到 65535 之间的整数。" >&2
  exit 1
fi

if [[ ! "$REMOTE_PORT" =~ ^[0-9]+$ ]] || (( REMOTE_PORT < 1 || REMOTE_PORT > 65535 )); then
  echo "错误：--remote-port 必须是 1 到 65535 之间的整数。" >&2
  exit 1
fi

echo "==> 端口转发：http://127.0.0.1:${LOCAL_PORT} -> ${HOST}:127.0.0.1:${REMOTE_PORT}"
if [[ "$DRY_RUN" == true ]]; then
  echo "预览命令：ssh -N -L ${LOCAL_PORT}:127.0.0.1:${REMOTE_PORT} -- ${HOST}"
  exit 0
fi

exec ssh -N -L "${LOCAL_PORT}:127.0.0.1:${REMOTE_PORT}" -- "$HOST"
