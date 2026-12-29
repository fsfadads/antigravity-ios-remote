# Antigravity iOS Remote

面向 **Google Antigravity** 的移动端（iOS PWA 风格）配置控制台与开源辅助工具集，聚焦一个实际问题：**个人电脑关机后，如何在手机上持续使用 Antigravity 对话与推进任务。**

> 本项目仅基于官方公开的 CLI 与云端能力编排，不探测或调用未公开的内部本地服务（如私有 `Jetbox` Protobuf 接口），也不复刻 Google 官方闭源的云端后端或 Mobile App。

## 核心方案

| 方案 | 适用场景 | 个人电脑能否关机 | 核心工具 |
| :--- | :--- | :--- | :--- |
| **方案一：Remote Agents** | 纯代码仓库、通用对话、零运维 | 可以 | `antigravity.google` / Antigravity Mobile / `agy --remote-agent` |
| **方案二：VPS 常驻 Remote Control** | 需私有内网、自定义工具链或持久主机 | 可以（改为 VPS 常驻） | `agy remote-control start` / `tmux` / `systemd` / `agy --hub` + SSH 隧道或 Tailscale |

## 目录结构

```text
antigravity-ios-remote/
├── LICENSE                         # MIT 许可证
├── README.md                       # 使用说明与快速开始
├── docs/
│   └── ARCHITECTURE.md             # 边界说明、安全规范与选型参考
├── scripts/
│   ├── cloud-migrate/              # 方案一：本地项目推 GitHub 与生成 env-setup 模板
│   │   ├── prepare-remote-agent.sh
│   │   ├── prepare-remote-agent.ps1
│   │   └── env-setup.template.sh
│   └── vps-setup/                  # 方案二：Linux VPS 安装检查、守护模板与 SSH 隧道脚本
│       ├── install-and-configure.sh
│       ├── antigravity-remote.service.template
│       └── start-hub-tunnel.sh
└── web/                            # iOS 风格移动优先 PWA 控制台（Next.js + React + Tailwind）
```

## 快速开始

### 1. 本地启动 Web 控制台

环境要求：Node.js 20+、npm。

```bash
cd web
npm install
npm run build
npx --yes serve out -l 3000
```

访问 `http://localhost:3000`（构建产物为纯静态目录 `web/out/`，也可直接托管到 GitHub Pages）。在 iOS Safari 中打开局域网或 Tailscale HTTPS 地址后，可“添加到主屏幕”以独立 PWA 模式使用。

### 2. 方案一：迁移到 Remote Agents

在你的项目目录执行（先检查脚本参数再运行）：

- **PowerShell**：
  ```powershell
  ./scripts/cloud-migrate/prepare-remote-agent.ps1 -ProjectPath "."
  ```
- **Bash**：
  ```bash
  bash ./scripts/cloud-migrate/prepare-remote-agent.sh "."
  ```

脚本会检查 Git 状态、远端仓库配置，并可选生成 `.antigravity/env-setup.sh` 模板（不会自动推送或修改你的凭据）。推送到 GitHub 后，在 `https://antigravity.google` 或 Antigravity Mobile 切换到 **Remote** 环境，或在 CLI 执行 `agy --remote-agent`。

> 提示：GitHub 仓库连接与 OAuth Marketplace 插件为个人 Google 账号功能；工作账号（Gemini Team / Workspace 按量付费）需管理员开启 Hosted remote agents；Gemini Enterprise 不支持。

### 3. 方案二：在 Linux VPS 部署常驻节点

上传或克隆本仓库到 24 小时开机的 Linux VPS 后执行：

```bash
bash ./scripts/vps-setup/install-and-configure.sh --mode daemon --user "$USER"
```

支持的模式：
- `--mode daemon`：生成并提示启用用户级 `systemd` 服务，运行 `agy remote-control start`。
- `--mode tmux`：生成 `tmux` 启动命令，运行 `agy --remote-control`。
- `--mode hub`：生成 `agy --hub` 提示，默认仅监听本机 `localhost:4400`，配合 `start-hub-tunnel.sh` 通过 `ssh -L` 转发访问。

首次使用前请先在 VPS 终端交互式运行一次 `agy` 完成 Google 账号登录缓存。**脚本默认只生成配置模板并打印待执行命令，传入 `--apply` 才会写入 `~/.config/systemd/user/` 或调用 `systemctl`。**

## 设计与性能规范

- 视觉配色：白（主）、黑与蓝（辅）、红（异常/危险状态）。
- 无大面积 `blur`/`backdrop-filter`，通过白底分层、细边框与轻阴影实现 iOS 界面层次感。
- 动画仅操作 `transform` 与 `opacity`，组件过渡不超过 `400ms`，按钮反馈不超过 `200ms`，并遵循 `prefers-reduced-motion`。
- 移动优先：点击目标最小 `44px`，输入框字号不小于 `16px`，不依赖 `hover`。
- 图标统一使用开源图标库 `lucide-react`，不使用 emoji。

## 安全说明

- 仓库内不包含任何 API Key、Token、账号密码或私有 IP。
- 脚本默认遵循最小权限原则，未传确认参数前不会擅自修改系统服务或执行 `git push`。
- `scripts/vps-setup/` 模板**尚未在真实 Linux VPS 环境端到端实测**，上线前请结合你的发行版路径（如 `which agy`）核对。

## 参考与致谢

- 官方文档：[Google Antigravity](https://antigravity.google) 及 [CLI 参考](https://antigravity.google/docs/cli/reference.md)
- 选型与前端架构灵感：[tysonnbt/Antigravity-Deck](https://github.com/tysonnbt/Antigravity-Deck)（MIT）。本项目未直接拷贝其后端私有 Protobuf/Hub LS 探测逻辑。
