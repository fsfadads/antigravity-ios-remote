'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/**
 * iOS 风格分段控制器：使用 transform 平滑位移白色滑块，无布局属性动画
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  const activeIndex = Math.max(
    0,
    options.findIndex((item) => item.value === value),
  );
  const count = options.length;

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="relative grid rounded-[12px] p-1"
      style={{
        backgroundColor: 'var(--bg-subtle)',
        gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
      }}
    >
      <div
        aria-hidden="true"
        className="ios-morph-thumb pointer-events-none absolute top-1 bottom-1 left-1 rounded-[9px] bg-white"
        style={{
          width: `calc((100% - 8px) / ${count})`,
          transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
        }}
      />
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            className="ios-pressable relative z-10 min-h-[44px] rounded-[9px] px-2 text-[14px] font-medium"
            style={{
              color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 复制文本并反馈微状态
 */
export function CopyButton({
  text,
  label = '复制',
  onNotify,
  variant = 'ghost',
  disabled = false,
}: {
  text: string;
  label?: string;
  onNotify: (message: string, tone?: 'normal' | 'danger') => void;
  variant?: 'ghost' | 'primary';
  disabled?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (disabled) {
      return;
    }
    if (!navigator.clipboard) {
      onNotify('当前环境不支持自动复制，请长按手动选择', 'danger');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify('已复制到剪贴板');
    } catch {
      onNotify('复制失败，请手动选中代码文本', 'danger');
    }
  }

  const isPrimary = variant === 'primary';

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={disabled}
      className="ios-pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] px-3.5 text-[14px] font-medium disabled:opacity-45"
      style={
        isPrimary
          ? { backgroundColor: 'var(--accent-blue)', color: '#ffffff' }
          : {
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-primary)',
            }
      }
    >
      {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      <span>{copied ? '已复制' : label}</span>
    </button>
  );
}

/**
 * 生成并触发纯文本文件下载
 */
export function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * 简洁代码预览卡片，支持复制与可选下载
 */
export function CodeBlock({
  title,
  content,
  filename,
  onNotify,
  disabled = false,
}: {
  title: string;
  content: string;
  filename?: string;
  onNotify: (message: string, tone?: 'normal' | 'danger') => void;
  disabled?: boolean;
}) {
  return (
    <div
      className="overflow-hidden rounded-[16px]"
      style={{
        backgroundColor: '#f8f9fb',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
        style={{ borderBottom: '1px solid var(--border-hairline)' }}
      >
        <span className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
          {title}
        </span>
        <div className="flex items-center gap-2">
          {filename ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                downloadTextFile(filename, content);
                onNotify(`已下载 ${filename}`);
              }}
              className="ios-pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] px-3 text-[13px] font-medium disabled:opacity-45"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>下载</span>
            </button>
          ) : null}
          <CopyButton text={content} disabled={disabled} onNotify={onNotify} />
        </div>
      </div>
      <pre
        className="overflow-x-auto p-3.5 text-[13px] leading-relaxed"
        style={{ color: 'var(--text-primary)' }}
      >
        <code>{content}</code>
      </pre>
    </div>
  );
}

/**
 * 底部轻量通知条，带出现与消失过渡动画
 */
export function StatusToast({
  message,
  tone,
  closing,
  onClose,
}: {
  message: string;
  tone: 'normal' | 'danger';
  closing: boolean;
  onClose: () => void;
}) {
  const isDanger = tone === 'danger';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto flex items-center justify-between gap-3 rounded-[14px] px-4 py-2.5 text-[14px] font-medium ${
        closing ? 'ios-toast-exit' : 'ios-toast-enter'
      }`}
      style={{
        backgroundColor: isDanger ? 'var(--status-danger)' : 'var(--text-primary)',
        color: '#ffffff',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)',
      }}
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="关闭提示"
        className="ios-pressable flex min-h-[44px] min-w-[44px] -mr-2 items-center justify-center rounded-[10px]"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
