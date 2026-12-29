'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Cloud,
  LayoutGrid,
  RotateCcw,
  Server,
  ShieldAlert,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  AccountType,
  buildEnvSetupScript,
  buildVpsArtifact,
  FileDependency,
  getStackLabel,
  recommendApproach,
  StackPreset,
  validateVpsConfig,
  VpsConfig,
  VpsMode,
} from '@/lib/generators';
import { CodeBlock, CopyButton, SegmentedControl, StatusToast } from '@/components/ios-ui';

type TabKey = 'overview' | 'cloud' | 'vps' | 'wizard';

interface ToastState {
  id: number;
  message: string;
  tone: 'normal' | 'danger';
  closing: boolean;
}

const STORAGE_KEY_CHECKLIST = 'agy_ios_remote_checklist_v1';
const STORAGE_KEY_VPS = 'agy_ios_remote_vps_v1';

const TAB_ITEMS: { key: TabKey; label: string; Icon: typeof LayoutGrid }[] = [
  { key: 'overview', label: '概览', Icon: LayoutGrid },
  { key: 'cloud', label: '云端', Icon: Cloud },
  { key: 'vps', label: 'VPS', Icon: Server },
  { key: 'wizard', label: '向导', Icon: BookOpen },
];

const CLOUD_CHECKLIST_ITEMS: { id: string; title: string; hint: string }[] = [
  {
    id: 'clean-secrets',
    title: '排查本地敏感文件',
    hint: '确认 .env、私钥与 API Key 均在 .gitignore 中',
  },
  {
    id: 'push-github',
    title: '代码推送至 GitHub',
    hint: 'Remote Agents 只能读取已推送的仓库分支',
  },
  {
    id: 'env-setup',
    title: '准备 env-setup 脚本',
    hint: '在下方生成 .antigravity/env-setup.sh 并提交',
  },
  {
    id: 'switch-remote',
    title: '手机切换 Remote 环境',
    hint: '打开 antigravity.google 或 Mobile App 关联仓库',
  },
];

const DEFAULT_VPS_CONFIG: VpsConfig = {
  mode: 'daemon',
  username: 'ubuntu',
  host: 'vps.example.com',
  serviceName: 'antigravity-remote',
  agyPath: '',
  localPort: '4400',
};

const ALL_STACKS: StackPreset[] = ['node-npm', 'node-pnpm', 'python-pip', 'python-pyproject'];

function isValidTab(raw: string): raw is TabKey {
  return raw === 'overview' || raw === 'cloud' || raw === 'vps' || raw === 'wizard';
}

export function RemoteApp() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [dependency, setDependency] = useState<FileDependency>('cloud-repo');
  const [account, setAccount] = useState<AccountType>('personal');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [selectedStacks, setSelectedStacks] = useState<StackPreset[]>(['node-npm']);
  const [extraCommand, setExtraCommand] = useState('');
  const [vpsConfig, setVpsConfig] = useState<VpsConfig>(DEFAULT_VPS_CONFIG);
  const [confirmClear, setConfirmClear] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastCloseRef = useRef<number | null>(null);

  // 初始化 URL hash 与已保存的非敏感本地配置
  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (isValidTab(hash)) {
      setActiveTab(hash);
    }

    const rawChecklist = window.localStorage.getItem(STORAGE_KEY_CHECKLIST);
    if (rawChecklist) {
      try {
        const parsed = JSON.parse(rawChecklist);
        if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) {
          setCheckedIds(parsed);
        }
      } catch {
        window.localStorage.removeItem(STORAGE_KEY_CHECKLIST);
      }
    }

    const rawVps = window.localStorage.getItem(STORAGE_KEY_VPS);
    if (rawVps) {
      try {
        const parsed = JSON.parse(rawVps);
        if (
          parsed &&
          typeof parsed === 'object' &&
          (parsed.mode === 'daemon' || parsed.mode === 'tmux' || parsed.mode === 'hub') &&
          typeof parsed.username === 'string' &&
          typeof parsed.host === 'string' &&
          typeof parsed.serviceName === 'string' &&
          typeof parsed.agyPath === 'string' &&
          typeof parsed.localPort === 'string'
        ) {
          setVpsConfig(parsed);
        }
      } catch {
        window.localStorage.removeItem(STORAGE_KEY_VPS);
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (toastCloseRef.current !== null) {
        window.clearTimeout(toastCloseRef.current);
      }
    };
  }, []);

  function notify(message: string, tone: 'normal' | 'danger' = 'normal') {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    if (toastCloseRef.current !== null) {
      window.clearTimeout(toastCloseRef.current);
    }
    const id = Date.now();
    setToast({ id, message, tone, closing: false });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((current) => (current && current.id === id ? { ...current, closing: true } : current));
      toastCloseRef.current = window.setTimeout(() => {
        setToast((current) => (current && current.id === id ? null : current));
      }, 190);
    }, 2200);
  }

  function closeToast() {
    if (!toast) {
      return;
    }
    const currentId = toast.id;
    setToast({ ...toast, closing: true });
    if (toastCloseRef.current !== null) {
      window.clearTimeout(toastCloseRef.current);
    }
    toastCloseRef.current = window.setTimeout(() => {
      setToast((current) => (current && current.id === currentId ? null : current));
    }, 190);
  }

  function switchTab(next: TabKey) {
    setActiveTab(next);
    setConfirmClear(false);
    window.history.replaceState(null, '', `#${next}`);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function toggleChecklist(id: string) {
    const next = checkedIds.includes(id)
      ? checkedIds.filter((item) => item !== id)
      : [...checkedIds, id];
    setCheckedIds(next);
    window.localStorage.setItem(STORAGE_KEY_CHECKLIST, JSON.stringify(next));
  }

  function resetChecklist() {
    setCheckedIds([]);
    window.localStorage.removeItem(STORAGE_KEY_CHECKLIST);
    notify('已重置迁移清单');
  }

  function updateVpsConfig(patch: Partial<VpsConfig>) {
    const next = { ...vpsConfig, ...patch };
    setVpsConfig(next);
    window.localStorage.setItem(STORAGE_KEY_VPS, JSON.stringify(next));
  }

  function toggleStack(preset: StackPreset) {
    setSelectedStacks((prev) =>
      prev.includes(preset) ? prev.filter((item) => item !== preset) : [...prev, preset],
    );
  }

  function clearLocalData() {
    window.localStorage.removeItem(STORAGE_KEY_CHECKLIST);
    window.localStorage.removeItem(STORAGE_KEY_VPS);
    setCheckedIds([]);
    setVpsConfig(DEFAULT_VPS_CONFIG);
    setSelectedStacks(['node-npm']);
    setExtraCommand('');
    setConfirmClear(false);
    notify('已清除全部本地偏好数据');
  }

  const recommendation = useMemo(
    () => recommendApproach(dependency, account),
    [dependency, account],
  );

  const envSetupContent = useMemo(
    () => buildEnvSetupScript(selectedStacks, extraCommand),
    [selectedStacks, extraCommand],
  );

  const vpsErrors = useMemo(() => validateVpsConfig(vpsConfig), [vpsConfig]);
  const hasVpsErrors = Object.keys(vpsErrors).length > 0;
  const vpsArtifact = useMemo(
    () => (hasVpsErrors ? null : buildVpsArtifact(vpsConfig)),
    [vpsConfig, hasVpsErrors],
  );

  const activeTabIndex = TAB_ITEMS.findIndex((item) => item.key === activeTab);
  const checklistDoneCount = checkedIds.length;
  const checklistProgress = checklistDoneCount / CLOUD_CHECKLIST_ITEMS.length;

  return (
    <div className="min-h-dvh pb-28">
      {/* 顶部实色导航栏 */}
      <header className="ios-bar-top sticky top-0 z-30">
        <div className="mx-auto flex max-w-[480px] items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-[18px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Antigravity Remote
            </h1>
            <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              关机后手机持续对话 · 方案一与方案二
            </p>
          </div>
          <a
            href="https://antigravity.google"
            target="_blank"
            rel="noreferrer"
            className="ios-pressable inline-flex min-h-[44px] items-center gap-1 rounded-[12px] px-3 text-[13px] font-medium"
            style={{
              backgroundColor: 'var(--accent-blue-soft)',
              color: 'var(--accent-blue)',
            }}
          >
            <span>官网</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[480px] px-4 pt-4">
        <div key={activeTab} className="ios-panel-enter space-y-4">
          {activeTab === 'overview' ? (
            <>
              <section className="ios-card p-4">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold">关机后还能继续对话吗</h2>
                    <p className="mt-1 text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      本地 Remote Control 在电脑关机后会断开。请选择下面的云端托管或 VPS 常驻路径。
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <p className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      项目文件位置
                    </p>
                    <SegmentedControl<FileDependency>
                      ariaLabel="选择项目文件位置"
                      value={dependency}
                      onChange={setDependency}
                      options={[
                        { value: 'cloud-repo', label: '已推 GitHub' },
                        { value: 'local-only', label: '仅本地电脑' },
                      ]}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      账号类型
                    </p>
                    <SegmentedControl<AccountType>
                      ariaLabel="选择 Google 账号类型"
                      value={account}
                      onChange={setAccount}
                      options={[
                        { value: 'personal', label: '个人账号' },
                        { value: 'workspace', label: 'Workspace' },
                        { value: 'enterprise', label: 'Enterprise' },
                      ]}
                    />
                  </div>
                </div>

                <div
                  className="mt-4 rounded-[16px] p-3.5"
                  style={{
                    backgroundColor:
                      recommendation.severity === 'danger'
                        ? 'var(--status-danger-soft)'
                        : recommendation.severity === 'warning'
                          ? 'var(--bg-subtle)'
                          : 'var(--accent-blue-soft)',
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    {recommendation.severity === 'danger' ? (
                      <ShieldAlert
                        className="mt-0.5 h-5 w-5 shrink-0"
                        style={{ color: 'var(--status-danger)' }}
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="mt-0.5 h-5 w-5 shrink-0"
                        style={{
                          color:
                            recommendation.severity === 'warning'
                              ? 'var(--text-primary)'
                              : 'var(--accent-blue)',
                        }}
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-[15px] font-semibold"
                        style={{
                          color:
                            recommendation.severity === 'danger'
                              ? 'var(--status-danger)'
                              : 'var(--text-primary)',
                        }}
                      >
                        {recommendation.title}
                      </p>
                      <p className="mt-0.5 text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                        {recommendation.summary}
                      </p>
                      <p className="mt-1.5 text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {recommendation.detail}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab(recommendation.kind === 'cloud' ? 'cloud' : 'vps')}
                    className="ios-pressable mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-[12px] text-[14px] font-semibold text-white"
                    style={{
                      backgroundColor:
                        recommendation.severity === 'danger'
                          ? 'var(--text-primary)'
                          : 'var(--accent-blue)',
                    }}
                  >
                    {recommendation.kind === 'cloud' ? '前往方案一：云端迁移' : '前往方案二：VPS 部署'}
                  </button>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-3">
                <button
                  type="button"
                  onClick={() => switchTab('cloud')}
                  className="ios-card ios-pressable flex min-h-[44px] items-start gap-3 p-4 text-left"
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
                    style={{
                      backgroundColor: 'var(--accent-blue-soft)',
                      color: 'var(--accent-blue)',
                    }}
                  >
                    <Cloud className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[15px] font-semibold">方案一 · Remote Agents</h3>
                      <span className="text-[12px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                        {checklistDoneCount}/{CLOUD_CHECKLIST_ITEMS.length}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Google 托管云环境运行，无需运维服务器，个人电脑可彻底关机。
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => switchTab('vps')}
                  className="ios-card ios-pressable flex min-h-[44px] items-start gap-3 p-4 text-left"
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Server className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-semibold">方案二 · VPS 常驻节点</h3>
                    <p className="mt-1 text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      在 24 小时开机的 Linux VPS 上运行 agy remote-control、tmux 或 agy --hub。
                    </p>
                  </div>
                </button>
              </section>
            </>
          ) : null}

          {activeTab === 'cloud' ? (
            <>
              <section className="ios-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[16px] font-semibold">Remote Agents 迁移清单</h2>
                    <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                      进度保存在本机浏览器，不含任何账号凭据
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetChecklist}
                    aria-label="重置清单"
                    className="ios-pressable inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px]"
                    style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* 进度条仅使用 transform: scaleX，绝不动画 width */}
                <div
                  className="mt-3 h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div
                    className="h-full origin-left rounded-full"
                    style={{
                      backgroundColor: 'var(--accent-blue)',
                      transform: `scaleX(${checklistProgress})`,
                      transition: 'transform 260ms var(--ease-ios)',
                    }}
                  />
                </div>

                <ul className="mt-3 divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                  {CLOUD_CHECKLIST_ITEMS.map((item) => {
                    const checked = checkedIds.includes(item.id);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => toggleChecklist(item.id)}
                          className="ios-pressable flex min-h-[56px] w-full items-start gap-3 py-3 text-left"
                        >
                          {checked ? (
                            <CheckCircle2
                              className="mt-0.5 h-5 w-5 shrink-0"
                              style={{ color: 'var(--accent-blue)' }}
                              aria-hidden="true"
                            />
                          ) : (
                            <Circle
                              className="mt-0.5 h-5 w-5 shrink-0"
                              style={{ color: 'var(--text-tertiary)' }}
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className="text-[15px] font-medium"
                              style={{
                                color: checked ? 'var(--text-tertiary)' : 'var(--text-primary)',
                                textDecoration: checked ? 'line-through' : 'none',
                              }}
                            >
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                              {item.hint}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section className="ios-card space-y-3 p-4">
                <div>
                  <h2 className="text-[16px] font-semibold">env-setup.sh 生成器</h2>
                  <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                    用于 Remote Agents 自动安装依赖，严禁填入密码或 Token
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {ALL_STACKS.map((preset) => {
                    const active = selectedStacks.includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => toggleStack(preset)}
                        className="ios-pressable min-h-[44px] rounded-[12px] px-3 text-[13px] font-medium"
                        style={{
                          backgroundColor: active ? 'var(--text-primary)' : 'var(--bg-subtle)',
                          color: active ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        {getStackLabel(preset)}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="extra-command"
                    className="block text-[13px] font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    额外命令（可选）
                  </label>
                  <input
                    id="extra-command"
                    type="text"
                    value={extraCommand}
                    onChange={(event) => setExtraCommand(event.target.value)}
                    placeholder="例如：npm run build"
                    className="min-h-[44px] w-full rounded-[12px] px-3 text-[16px] outline-none"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                <CodeBlock
                  title=".antigravity/env-setup.sh"
                  filename="env-setup.sh"
                  content={envSetupContent}
                  onNotify={notify}
                />
              </section>

              <section className="ios-card space-y-2.5 p-4">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4" style={{ color: 'var(--accent-blue)' }} aria-hidden="true" />
                  <h3 className="text-[15px] font-semibold">CLI 直接启动云端会话</h3>
                </div>
                <CodeBlock
                  title="公开 CLI 命令"
                  content="agy --remote-agent"
                  onNotify={notify}
                />
              </section>
            </>
          ) : null}

          {activeTab === 'vps' ? (
            <>
              <section className="ios-card space-y-3 p-4">
                <div>
                  <h2 className="text-[16px] font-semibold">VPS 常驻配置生成器</h2>
                  <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                    仅基于官方公开 CLI 参数，生成前执行严格格式校验
                  </p>
                </div>

                <SegmentedControl<VpsMode>
                  ariaLabel="选择 VPS 常驻模式"
                  value={vpsConfig.mode}
                  onChange={(mode) => updateVpsConfig({ mode })}
                  options={[
                    { value: 'daemon', label: '守护' },
                    { value: 'tmux', label: '会话' },
                    { value: 'hub', label: 'Web 隧道' },
                  ]}
                />

                <div className="space-y-3 pt-1">
                  <div className="space-y-1">
                    <label
                      htmlFor="vps-user"
                      className="block text-[13px] font-medium"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Linux 用户名
                    </label>
                    <input
                      id="vps-user"
                      type="text"
                      value={vpsConfig.username}
                      onChange={(event) => updateVpsConfig({ username: event.target.value })}
                      className="min-h-[44px] w-full rounded-[12px] px-3 text-[16px] outline-none"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-primary)',
                        border: vpsErrors.username
                          ? '1px solid var(--status-danger)'
                          : '1px solid transparent',
                      }}
                    />
                    {vpsErrors.username ? (
                      <p className="text-[12px] font-medium" style={{ color: 'var(--status-danger)' }}>
                        {vpsErrors.username}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="vps-service"
                      className="block text-[13px] font-medium"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      服务 / tmux 会话名称
                    </label>
                    <input
                      id="vps-service"
                      type="text"
                      value={vpsConfig.serviceName}
                      onChange={(event) => updateVpsConfig({ serviceName: event.target.value })}
                      className="min-h-[44px] w-full rounded-[12px] px-3 text-[16px] outline-none"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-primary)',
                        border: vpsErrors.serviceName
                          ? '1px solid var(--status-danger)'
                          : '1px solid transparent',
                      }}
                    />
                    {vpsErrors.serviceName ? (
                      <p className="text-[12px] font-medium" style={{ color: 'var(--status-danger)' }}>
                        {vpsErrors.serviceName}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="vps-agy-path"
                      className="block text-[13px] font-medium"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      agy 可执行路径（留空默认 $HOME/.local/bin/agy）
                    </label>
                    <input
                      id="vps-agy-path"
                      type="text"
                      value={vpsConfig.agyPath}
                      onChange={(event) => updateVpsConfig({ agyPath: event.target.value })}
                      placeholder="$HOME/.local/bin/agy"
                      className="min-h-[44px] w-full rounded-[12px] px-3 text-[16px] outline-none"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-primary)',
                        border: vpsErrors.agyPath
                          ? '1px solid var(--status-danger)'
                          : '1px solid transparent',
                      }}
                    />
                    {vpsErrors.agyPath ? (
                      <p className="text-[12px] font-medium" style={{ color: 'var(--status-danger)' }}>
                        {vpsErrors.agyPath}
                      </p>
                    ) : null}
                  </div>

                  {vpsConfig.mode === 'hub' ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="vps-host"
                          className="block text-[13px] font-medium"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          VPS 主机或 IP
                        </label>
                        <input
                          id="vps-host"
                          type="text"
                          value={vpsConfig.host}
                          onChange={(event) => updateVpsConfig({ host: event.target.value })}
                          className="min-h-[44px] w-full rounded-[12px] px-3 text-[16px] outline-none"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--text-primary)',
                            border: vpsErrors.host
                              ? '1px solid var(--status-danger)'
                              : '1px solid transparent',
                          }}
                        />
                        {vpsErrors.host ? (
                          <p className="text-[12px] font-medium" style={{ color: 'var(--status-danger)' }}>
                            {vpsErrors.host}
                          </p>
                        ) : null}
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="vps-port"
                          className="block text-[13px] font-medium"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          本地转发端口
                        </label>
                        <input
                          id="vps-port"
                          type="number"
                          inputMode="numeric"
                          value={vpsConfig.localPort}
                          onChange={(event) => updateVpsConfig({ localPort: event.target.value })}
                          className="min-h-[44px] w-full rounded-[12px] px-3 text-[16px] outline-none"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--text-primary)',
                            border: vpsErrors.localPort
                              ? '1px solid var(--status-danger)'
                              : '1px solid transparent',
                          }}
                        />
                        {vpsErrors.localPort ? (
                          <p className="text-[12px] font-medium" style={{ color: 'var(--status-danger)' }}>
                            {vpsErrors.localPort}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>

              {hasVpsErrors ? (
                <section
                  className="rounded-[16px] p-4"
                  style={{
                    backgroundColor: 'var(--status-danger-soft)',
                    color: 'var(--status-danger)',
                  }}
                >
                  <p className="text-[14px] font-medium">
                    请先修正上方表单错误，再生成部署命令。
                  </p>
                </section>
              ) : vpsArtifact ? (
                <section className="ios-card space-y-3 p-4">
                  <CodeBlock
                    title="部署步骤"
                    content={vpsArtifact.commands}
                    onNotify={notify}
                  />
                  <CodeBlock
                    title="配套脚本命令（默认 dry-run 预览）"
                    content={vpsArtifact.helperScriptCmd}
                    onNotify={notify}
                  />
                  {vpsConfig.mode === 'daemon' ? (
                    <CodeBlock
                      title={`systemd 单元（${vpsArtifact.filename}）`}
                      filename={vpsArtifact.filename}
                      content={vpsArtifact.serviceUnit}
                      onNotify={notify}
                    />
                  ) : null}
                  <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    提示：systemd 与 tmux 命令尚未在真实 Linux VPS 端到端实测，部署前请通过 which agy 核对路径；agy --hub 严禁直接暴露公网端口。
                  </p>
                </section>
              ) : null}
            </>
          ) : null}

          {activeTab === 'wizard' ? (
            <>
              <section className="ios-card space-y-3 p-4">
                <h2 className="text-[16px] font-semibold">仓库内置脚本</h2>
                <CodeBlock
                  title="方案一 · PowerShell 检查脚本"
                  content={'./scripts/cloud-migrate/prepare-remote-agent.ps1 -ProjectPath "." -WriteEnvSetup'}
                  onNotify={notify}
                />
                <CodeBlock
                  title="方案一 · Bash 检查脚本"
                  content={'bash ./scripts/cloud-migrate/prepare-remote-agent.sh "." --write-env-setup'}
                  onNotify={notify}
                />
                <CodeBlock
                  title="方案二 · VPS 部署脚本（预览）"
                  content={'bash ./scripts/vps-setup/install-and-configure.sh --mode daemon --user ubuntu'}
                  onNotify={notify}
                />
              </section>

              <section className="ios-card space-y-2.5 p-4">
                <h2 className="text-[16px] font-semibold">能力边界与安全声明</h2>
                <ul className="space-y-2 text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  <li>仅使用官方公开 CLI（agy --remote-agent、agy remote-control start、agy --remote-control、agy --hub）。</li>
                  <li>不探测或调用内部 Hub Language Server / 私有 Jetbox 二进制 Protobuf。</li>
                  <li>所有表单配置仅在本地浏览器处理，不上传任何第三方服务器。</li>
                  <li>前端技术栈选型参考 tysonnbt/Antigravity-Deck（MIT），本项目按 MIT 协议独立构建。</li>
                </ul>
              </section>

              <section className="ios-card space-y-2.5 p-4">
                <h2 className="text-[16px] font-semibold">添加到 iOS 主屏幕</h2>
                <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  构建产物为纯静态站点（web/out）。部署至 GitHub Pages 或 HTTPS 内网地址后，在 Safari 点击分享并选择添加到主屏幕即可独立打开。
                </p>
                <div className="pt-1">
                  <CopyButton
                    text="cd web && npm install && npm run build"
                    label="复制构建命令"
                    variant="primary"
                    onNotify={notify}
                  />
                </div>
              </section>

              <section className="ios-card p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-[15px] font-semibold">清除本地数据</h3>
                    <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      重置清单勾选状态与 VPS 表单缓存
                    </p>
                  </div>
                  {confirmClear ? (
                    <div className="flex shrink-0 items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="ios-pressable min-h-[44px] whitespace-nowrap rounded-[12px] px-4 text-[13px] font-medium"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={clearLocalData}
                        className="ios-pressable min-h-[44px] whitespace-nowrap rounded-[12px] px-4 text-[13px] font-medium text-white"
                        style={{ backgroundColor: 'var(--status-danger)' }}
                      >
                        确认清除
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="ios-pressable inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[12px] px-4 text-[13px] font-medium"
                      style={{
                        backgroundColor: 'var(--status-danger-soft)',
                        color: 'var(--status-danger)',
                      }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>清除</span>
                    </button>
                  )}
                </div>
              </section>
            </>
          ) : null}
        </div>
      </main>

      {/* 浮动通知条 */}
      {toast ? (
        <div className="pointer-events-none fixed right-0 bottom-[78px] left-0 z-40 mx-auto max-w-[480px] px-4">
          <StatusToast
            message={toast.message}
            tone={toast.tone}
            closing={toast.closing}
            onClose={closeToast}
          />
        </div>
      ) : null}

      {/* 底部 iOS 实色 Tab 导航栏 */}
      <nav aria-label="主导航" className="ios-bar-bottom fixed right-0 bottom-0 left-0 z-30">
        <div className="relative mx-auto grid max-w-[480px] grid-cols-4 px-2 pt-1.5">
          <div
            aria-hidden="true"
            className="ios-tab-indicator pointer-events-none absolute top-0 left-2 h-[2px] rounded-full"
            style={{
              width: 'calc((100% - 16px) / 4)',
              backgroundColor: 'var(--accent-blue)',
              transform: `translate3d(${activeTabIndex * 100}%, 0, 0)`,
            }}
          />
          {TAB_ITEMS.map(({ key, label, Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => switchTab(key)}
                aria-current={active ? 'page' : undefined}
                className="ios-pressable flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[12px]"
                style={{
                  color: active ? 'var(--accent-blue)' : 'var(--text-tertiary)',
                }}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[11px] font-medium">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
