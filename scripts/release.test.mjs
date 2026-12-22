import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nextVersion, prepare } from './release.mjs';

const initial = {
  version: '0.1.0',
  changes: [{ type: 'feature', scope: 'translation', description: '初始功能' }],
};
const pending = {
  changes: [{ type: 'fix', scope: 'settings', description: '修复设置' }],
};

test('递增版本并拒绝重复、回退和非规范数字', () => {
  for (const [arg, want] of Object.entries({
    patch: '0.1.10',
    minor: '0.2.0',
    major: '1.0.0',
    '2.0.1': '2.0.1',
  }))
    expect(nextVersion('0.1.9', arg)).toBe(want);
  for (const bad of ['0.1.9', '0.1.8', '0.01.10', 'v1.0.0', '1.0'])
    expect(() => nextVersion('0.1.9', bad)).toThrow();
});

test('预览、标签冲突、未提交修改、检查失败恢复和成功归档', () => {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), 'vadu-release-'));
  const git = (...args) =>
    execFileSync('git', [
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'tag.gpgsign=false',
      ...args,
    ]);
  const snapshots = () =>
    Object.fromEntries(
      [
        'nsh.json',
        'CHANGELOG.md',
        'changelog/0.1.0.json',
        'changelog/current.json',
        'changelog/unreleased.json',
        'docs/releases/v0.1.1.md',
      ].map((file) => [
        file,
        existsSync(file) ? readFileSync(file, 'utf8') : null,
      ]),
    );
  try {
    process.chdir(dir);
    git('init', '-q');
    mkdirSync('changelog');
    mkdirSync('docs/releases', { recursive: true });
    writeFileSync(
      'nsh.json',
      JSON.stringify({ version: '0.1.0', build: 1 }, null, 2),
    );
    writeFileSync('changelog/0.1.0.json', JSON.stringify(initial, null, 2));
    writeFileSync('changelog/current.json', JSON.stringify(initial, null, 2));
    writeFileSync(
      'changelog/unreleased.json',
      JSON.stringify(pending, null, 2),
    );
    writeFileSync('CHANGELOG.md', '# 更新日志\n');

    const before = snapshots();
    prepare('patch', true);
    expect(snapshots()).toEqual(before);
    expect(existsSync('changelog/0.1.1.json')).toBe(false);
    expect(() => prepare('patch', false)).toThrow('工作树');

    git('add', '-A');
    git('commit', '-qm', 'init');
    writeFileSync('docs/releases/v0.1.1.md', '手写补充说明\n');
    git('add', '-A');
    git('commit', '-qm', 'notes');
    git('tag', 'v0.2.0');
    expect(() => prepare('minor', false)).toThrow('标签');

    const rollback = snapshots();
    expect(() =>
      prepare('patch', false, () => {
        throw Error('failed');
      }),
    ).toThrow('failed');
    expect(snapshots()).toEqual(rollback);

    const calls = [];
    prepare('patch', false, (...args) => calls.push(args));
    expect(calls).toEqual([
      ['nsh', 'check'],
      ['nsh', 'test'],
    ]);
    expect(JSON.parse(readFileSync('nsh.json', 'utf8'))).toEqual({
      version: '0.1.1',
      build: 2,
    });
    const released = {
      version: '0.1.1',
      changes: pending.changes,
    };
    expect(JSON.parse(readFileSync('changelog/0.1.1.json', 'utf8'))).toEqual(
      released,
    );
    expect(JSON.parse(readFileSync('changelog/current.json', 'utf8'))).toEqual(
      released,
    );
    expect(
      JSON.parse(readFileSync('changelog/unreleased.json', 'utf8')),
    ).toEqual({ changes: [] });
    const changelog = readFileSync('CHANGELOG.md', 'utf8');
    expect(changelog).toContain('## 0.1.1');
    expect(changelog).toContain('设置：修复设置');
    expect(readFileSync('docs/releases/v0.1.1.md', 'utf8')).toContain(
      '## 额外说明\n\n手写补充说明',
    );
  } finally {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  }
});
