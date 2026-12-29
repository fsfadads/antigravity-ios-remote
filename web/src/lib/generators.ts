// 方案一（Remote Agents）与方案二（VPS 常驻）的校验与配置生成纯函数

export type AccountType = 'personal' | 'workspace' | 'enterprise';
export type FileDependency = 'cloud-repo' | 'local-only';
export type VpsMode = 'daemon' | 'tmux' | 'hub';
export type StackPreset = 'node-npm' | 'node-pnpm' | 'python-pip' | 'python-pyproject';

export interface Recommendation {
  kind: 'cloud' | 'vps' | 'keep-on';
  title: string;
  summary: string;
  detail: string;
  severity: 'normal' | 'warning' | 'danger';
}

export interface VpsConfig {
  mode: VpsMode;
  username: string;
  host: string;
  serviceName: string;
  agyPath: string;
  localPort: string;
}

export interface VpsValidationErrors {
  username?: string;
  host?: string;
  serviceName?: string;
  agyPath?: string;
  localPort?: string;
}

const USERNAME_RE = /^[a-zA-Z0-9_.-]+$/;
const SERVICE_NAME_RE = /^[a-zA-Z0-9_-]+$/;
const HOST_RE = /^[a-zA-Z0-9._-]+$/;

// 根据依赖位置与账号类型给出唯一清晰的决策结论
export function recommendApproach(
  dependency: FileDependency,
  account: AccountType,
): Recommendation {
  if (dependency === 'local-only') {
    return {
      kind: 'vps',
      title: '推荐方案二：VPS 常驻节点',
      summary: '本地独有文件无法随关机带走',
      detail:
        '把开发环境迁到 24 小时开机的 Linux VPS 并运行 agy remote-control start，个人电脑关机后手机仍可连接；若必须读写当前家用电脑硬盘，则只能保持开机并禁休眠。',
      severity: 'warning',
    };
  }

  if (account === 'enterprise') {
    return {
      kind: 'vps',
      title: '改用方案二：VPS 常驻节点',
      summary: 'Gemini Enterprise 不支持云端 Remote Agents',
      detail:
        '根据官方账号限制，Gemini Enterprise 无法使用托管 Remote Agents。请在常驻主机或远程 Linux 服务器上使用 CLI / IDE / SSH。',
      severity: 'danger',
    };
  }

  if (account === 'workspace') {
    return {
      kind: 'cloud',
      title: '可用方案一（需管理员开启）',
      summary: 'Workspace 账号默认关闭 Hosted remote agents',
      detail:
        'Gemini Team 或 Google Workspace 按量付费账号需管理员在 Gemini Admin Console 手动开启。注意 GitHub 连接与 OAuth 插件仅面向个人 Google 账号。',
      severity: 'warning',
    };
  }

  return {
    kind: 'cloud',
    title: '推荐方案一：Remote Agents',
    summary: '零运维，电脑关机后手机照常继续',
    detail:
      '将代码推到 GitHub 后，在 antigravity.google 或 Antigravity Mobile 切换到 Remote 环境，或运行 agy --remote-agent。Free 到 Ultra 个人账号均支持。',
    severity: 'normal',
  };
}

// 严格校验 VPS 表单字段，不允许用静默兜底值掩盖非法输入
export function validateVpsConfig(config: VpsConfig): VpsValidationErrors {
  const errors: VpsValidationErrors = {};

  if (!config.username.trim()) {
    errors.username = '请输入 Linux 用户名';
  } else if (!USERNAME_RE.test(config.username.trim())) {
    errors.username = '仅允许字母、数字、点、下划线和连字符';
  }

  if (!config.serviceName.trim()) {
    errors.serviceName = '请输入服务或会话名称';
  } else if (!SERVICE_NAME_RE.test(config.serviceName.trim())) {
    errors.serviceName = '仅允许字母、数字、下划线和连字符';
  }

  if (config.agyPath.includes('\n') || config.agyPath.includes('\r')) {
    errors.agyPath = '路径不能包含换行符';
  } else if (config.agyPath.trim() && config.agyPath.trim().startsWith('-')) {
    errors.agyPath = '路径不能以连字符开头';
  }

  if (config.mode === 'hub') {
    const trimmedHost = config.host.trim();
    if (!trimmedHost) {
      errors.host = '请填写 VPS 域名或 IP 地址';
    } else if (trimmedHost.startsWith('-') || !HOST_RE.test(trimmedHost)) {
      errors.host = '主机地址格式无效';
    }

    const trimmedPort = config.localPort.trim();
    if (!/^\d+$/.test(trimmedPort)) {
      errors.localPort = '端口必须是整数';
    } else {
      const portNum = Number(trimmedPort);
      if (portNum < 1 || portNum > 65535) {
        errors.localPort = '端口范围必须为 1 至 65535';
      }
    }
  }

  return errors;
}

export interface VpsArtifact {
  filename: string;
  serviceUnit: string;
  commands: string;
  helperScriptCmd: string;
}

export function buildVpsArtifact(config: VpsConfig): VpsArtifact {
  const user = config.username.trim();
  const serviceName = config.serviceName.trim();
  const agyPath = config.agyPath.trim() || '$HOME/.local/bin/agy';
  const host = config.host.trim();
  const port = config.localPort.trim();

  const serviceUnit = `[Unit]
Description=Google Antigravity Remote Control Daemon
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=${agyPath} remote-control start
Restart=always
RestartSec=10
Environment=HOME=%h
Environment=PATH=%h/.local/bin:/usr/local/bin:/usr/bin:/bin

[Install]
WantedBy=default.target`;

  if (config.mode === 'daemon') {
    const commands = [
      '# 1. 如尚未安装 CLI，在 VPS 执行官方安装脚本',
      'curl -fsSL https://antigravity.google/cli/install.sh | bash',
      '# 2. 首次交互式运行并登录 Google 账号缓存凭据',
      'agy',
      `# 3. 写入 ~/.config/systemd/user/${serviceName}.service 后启用`,
      'systemctl --user daemon-reload',
      `systemctl --user enable --now ${serviceName}.service`,
      `systemctl --user status ${serviceName}.service`,
      `sudo loginctl enable-linger ${user}`,
    ].join('\n');

    return {
      filename: `${serviceName}.service`,
      serviceUnit,
      commands,
      helperScriptCmd: `bash ./scripts/vps-setup/install-and-configure.sh --mode daemon --user ${user} --service-name ${serviceName}`,
    };
  }

  if (config.mode === 'tmux') {
    const commands = [
      '# 1. 安装并首次交互登录 agy 后创建常驻会话',
      `tmux new -s ${serviceName}`,
      `${agyPath} --remote-control`,
      '# 2. 保持运行并后台脱离：按 Ctrl+B 然后按 D',
      '# 3. 下次重新查看日志或交互',
      `tmux attach -t ${serviceName}`,
    ].join('\n');

    return {
      filename: `${serviceName}-tmux.sh`,
      serviceUnit,
      commands,
      helperScriptCmd: `bash ./scripts/vps-setup/install-and-configure.sh --mode tmux --user ${user} --service-name ${serviceName}`,
    };
  }

  const commands = [
    '# 1. 在 VPS 启动仅监听本机回环的 Web 工作区（默认端口 4400）',
    `${agyPath} --hub`,
    '# 2. 在本地设备建立 SSH 端口转发（勿直接将 4400 暴露公网）',
    `ssh -N -L ${port}:127.0.0.1:4400 -- ${user}@${host}`,
    `# 3. 浏览器打开 http://127.0.0.1:${port}`,
  ].join('\n');

  return {
    filename: `${serviceName}-hub-tunnel.sh`,
    serviceUnit,
    commands,
    helperScriptCmd: `bash ./scripts/vps-setup/start-hub-tunnel.sh --host ${user}@${host} --port ${port}`,
  };
}

export function buildEnvSetupScript(
  presets: StackPreset[],
  extraCommand: string,
): string {
  const lines = [
    '#!/usr/bin/env bash',
    '# Antigravity Remote Agents 云端环境初始化脚本',
    '# 切勿在此文件硬编码 API Key、Token 或密码。',
    'set -euo pipefail',
    '',
    'echo "==> 开始准备依赖"',
  ];

  if (presets.includes('node-npm')) {
    lines.push('npm ci');
  }
  if (presets.includes('node-pnpm')) {
    lines.push('pnpm install --frozen-lockfile');
  }
  if (presets.includes('python-pip')) {
    lines.push('python3 -m pip install -r requirements.txt');
  }
  if (presets.includes('python-pyproject')) {
    lines.push('python3 -m pip install -e .');
  }

  const trimmedExtra = extraCommand.trim();
  if (trimmedExtra) {
    lines.push('', '# 自定义验证或构建命令', trimmedExtra);
  }

  lines.push('', 'echo "==> 环境准备完成"');
  return lines.join('\n');
}

export function getStackLabel(preset: StackPreset): string {
  switch (preset) {
    case 'node-npm':
      return 'Node (npm ci)';
    case 'node-pnpm':
      return 'Node (pnpm)';
    case 'python-pip':
      return 'Python (pip)';
    case 'python-pyproject':
      return 'Python (pyproject)';
  }
}
