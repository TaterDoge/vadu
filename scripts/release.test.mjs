import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nextVersion, prepare } from './release.mjs';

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

test('预览、标签冲突、未提交修改、检查失败恢复和成功更新', () => {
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
  try {
    process.chdir(dir);
    git('init', '-q');
    const original = JSON.stringify({ version: '0.1.0', build: 1 }, null, 2);
    const read = () => readFileSync('nsh.json', 'utf8');
    writeFileSync('nsh.json', original);
    prepare('patch', true);
    expect(read()).toBe(original);
    expect(() => prepare('patch', false)).toThrow('工作树');
    git('add', 'nsh.json');
    git('commit', '-qm', 'init');
    git('tag', 'v0.2.0');
    expect(() => prepare('minor', false)).toThrow('标签');
    expect(() =>
      prepare('patch', false, () => {
        throw Error('failed');
      }),
    ).toThrow('failed');
    expect(read()).toBe(original);
    const calls = [];
    prepare('patch', false, (...args) => calls.push(args));
    expect(calls).toEqual([
      ['nsh', 'check'],
      ['nsh', 'test'],
    ]);
    expect(JSON.parse(read())).toEqual({ version: '0.1.1', build: 2 });
  } finally {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  }
});
