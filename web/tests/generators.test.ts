import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildEnvSetupScript,
  buildVpsArtifact,
  recommendApproach,
  validateVpsConfig,
} from '../src/lib/generators.ts';

test('方案推荐：个人账号且已推 GitHub 时推荐方案一', () => {
  const result = recommendApproach('cloud-repo', 'personal');
  assert.equal(result.kind, 'cloud');
  assert.equal(result.severity, 'normal');
});

test('方案推荐：Enterprise 账号不支持 Remote Agents 并标红提醒', () => {
  const result = recommendApproach('cloud-repo', 'enterprise');
  assert.equal(result.kind, 'vps');
  assert.equal(result.severity, 'danger');
});

test('方案推荐：依赖本地独有文件时推荐方案二 VPS', () => {
  const result = recommendApproach('local-only', 'personal');
  assert.equal(result.kind, 'vps');
  assert.equal(result.severity, 'warning');
});

test('VPS 校验：拒绝非法用户名、服务名、主机注入与越界端口', () => {
  const errors = validateVpsConfig({
    mode: 'hub',
    username: 'root;rm -rf /',
    host: '-oProxyCommand=bad',
    serviceName: 'bad name!',
    agyPath: '/usr/bin/agy\nExecStart=/bin/sh',
    localPort: '70000',
  });
  assert.ok(errors.username);
  assert.ok(errors.host);
  assert.ok(errors.serviceName);
  assert.ok(errors.agyPath);
  assert.ok(errors.localPort);
});

test('VPS 校验：拒绝空用户名与非数字端口', () => {
  const errors = validateVpsConfig({
    mode: 'hub',
    username: '   ',
    host: 'vps.example.com',
    serviceName: 'agy-remote',
    agyPath: '',
    localPort: '4400abc',
  });
  assert.ok(errors.username);
  assert.ok(errors.localPort);
  assert.equal(errors.host, undefined);
});

test('VPS 产物生成：daemon 模式包含正确 systemd 单元与 linger 命令', () => {
  const artifact = buildVpsArtifact({
    mode: 'daemon',
    username: 'ubuntu',
    host: 'vps.example.com',
    serviceName: 'agy-daemon',
    agyPath: '/home/ubuntu/.local/bin/agy',
    localPort: '4400',
  });
  assert.equal(artifact.filename, 'agy-daemon.service');
  assert.match(artifact.serviceUnit, /ExecStart=\/home\/ubuntu\/\.local\/bin\/agy remote-control start/);
  assert.match(artifact.serviceUnit, /WantedBy=default\.target/);
  assert.match(artifact.commands, /systemctl --user enable --now agy-daemon\.service/);
  assert.match(artifact.commands, /sudo loginctl enable-linger ubuntu/);
});

test('env-setup 生成：按预设拼接依赖安装与额外命令', () => {
  const script = buildEnvSetupScript(['node-npm', 'python-pip'], 'npm run build');
  assert.match(script, /^#!\/usr\/bin\/env bash/);
  assert.match(script, /set -euo pipefail/);
  assert.match(script, /npm ci/);
  assert.match(script, /python3 -m pip install -r requirements\.txt/);
  assert.match(script, /npm run build/);
});
