# 架构与合规边界说明

## 1. 本项目解决什么问题

当你关闭个人电脑后，通过 **Remote Control** 连接到该电脑的会话会立即中断。本仓库将两条公开、合规的解决路径整合到一个移动端友好的 Web 工具与脚本套件中：

1. **方案一（Remote Agents）**：把代码托管在 GitHub，会话运行在 Google 托管的隔离云沙盒中，关机后手机仍可继续对话。
2. **方案二（VPS 常驻节点）**：把 `agy` 常驻运行在一台 24 小时开机的 Linux VPS 上，再通过官方 Remote Control 或 SSH 隧道访问 `agy --hub`。

## 2. 明确不做的事

- **不复刻或替代闭源后端**：Google 托管的 Remote Agents、Antigravity Mobile 与官方 Remote Control 中继服务均不属于开源范围。
- **不探测未公开内部本地服务**：社区部分项目（如直接读取桌面 IDE 私有 Hub Language Server / `Jetbox` 二进制 Protobuf 的方案）虽然能展示更多内部状态，但强依赖桌面端常驻且随版本更新易断裂。本项目明确只使用官方公开文档声明的 CLI 入口与工作流。
- **不代管用户凭据**：不在 Web 页面、仓库或配置文件中收集、持久化或回传 Google 密码、OAuth Token 或 GitHub Token。

## 3. 模块职责

| 模块 | 职责 | 边界 |
| :--- | :--- | :--- |
| `web/` | iOS 风格 PWA 控制台：方案决策对比、交互式部署命令生成器、Remote Agents 检查清单、`env-setup` 与 `systemd` 模板预览复制 | 纯前端静态/客户端生成，不向外部第三方服务器发送任何用户输入 |
| `scripts/cloud-migrate/` | 方案一辅助脚本：检查本地仓库与 Git 远端状态，生成 `.antigravity/env-setup.sh` 模板 | 不自动执行 `git push`，不读取或上传密钥文件 |
| `scripts/vps-setup/` | 方案二部署脚本：检查 `agy` 是否安装、生成 `systemd` 用户单元模板与 `tmux` / `ssh -L` 命令 | 默认 dry-run 预览；仅显式传入 `--apply` 时写入用户级服务文件 |

## 4. 公开 CLI 入口（依据官方文档）

- `curl -fsSL https://antigravity.google/cli/install.sh | bash`：Linux 安装脚本
- `agy`：首次交互式启动并完成账号登录
- `agy --remote-agent`：启动云端 Remote Agents 会话
- `agy remote-control start`：启动常驻后台 Remote Control 守护
- `agy --remote-control`：启动带 Remote Control 的 CLI 会话
- `agy --hub`：启动本机 Web 工作区（默认 `http://localhost:4400`，建议配合 SSH 端口转发或 Tailscale 访问，切勿直接裸露公网）

## 5. 选型参考

本项目采用 MIT 协议独立构建，前端技术栈（Next.js + React + Tailwind CSS）选型参考了 [tysonnbt/Antigravity-Deck](https://github.com/tysonnbt/Antigravity-Deck)（MIT），但未引入其后端私有协议实现。
