import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  aggregateReleases,
  assertKnownChanges,
  fetchPublishedReleases,
  mergeReleaseNotes,
  readReleases,
  readUnreleased,
  renderChangelog,
  renderReleaseNotes,
} from './changelog.mjs';

const feature = {
  type: 'feature',
  scope: 'translation',
  description: '支持对照译文',
};
const fix = { type: 'fix', scope: 'settings', description: '修复设置保存' };
const release = (version, changes = [feature]) => ({ version, changes });

test('读取版本记录并拒绝文件名与版本不一致', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vadu-changelog-'));
  try {
    writeFileSync(join(dir, '0.2.0.json'), JSON.stringify(release('0.2.0')));
    writeFileSync(join(dir, '0.1.0.json'), JSON.stringify(release('0.1.0')));
    writeFileSync(join(dir, 'current.json'), JSON.stringify(release('0.2.0')));
    writeFileSync(
      join(dir, 'unreleased.json'),
      JSON.stringify({ changes: [] }),
    );
    expect(readReleases(dir).map(({ version }) => version)).toEqual([
      '0.1.0',
      '0.2.0',
    ]);
    expect(readUnreleased(dir)).toEqual([]);
    writeFileSync(join(dir, '1.0.0.json'), JSON.stringify(release('1.0.1')));
    expect(() => readReleases(dir)).toThrow('文件名不一致');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('未发布记录只允许 changes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vadu-unreleased-'));
  try {
    writeFileSync(
      join(dir, 'unreleased.json'),
      JSON.stringify({ version: '0.2.0', changes: [fix] }),
    );
    expect(() => readUnreleased(dir)).toThrow('不能包含 version');
    writeFileSync(
      join(dir, 'unreleased.json'),
      JSON.stringify({ changes: [fix] }),
    );
    expect(readUnreleased(dir)).toEqual([fix]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('聚合已发布的稳定版并排除草稿、预发布和未来版本', () => {
  const releases = ['0.0.5', '0.0.6', '0.1.0', '0.2.0', '0.3.0'].map(
    (version) => release(version),
  );
  expect(
    aggregateReleases({
      releases,
      current: '0.2.0',
      published: [
        { tag_name: 'v0.1.0', draft: false, prerelease: false },
        { tag_name: 'v0.0.5', draft: false, prerelease: true },
        { tag_name: 'v0.0.6', draft: true, prerelease: false },
        { tag_name: 'v0.3.0', draft: false, prerelease: false },
        { tag_name: 'v0.2.0', draft: true, prerelease: false },
      ],
    }),
  ).toEqual({ releases: [release('0.1.0'), release('0.2.0')] });
});

test('聚合拒绝已发布版本缺记录、记录缺发布版本、重复和重复发布', () => {
  const base = {
    releases: [release('0.1.0'), release('0.1.1'), release('0.2.0')],
    current: '0.2.0',
    published: [
      { tag_name: 'v0.1.0', draft: false, prerelease: false },
      { tag_name: 'v0.2.0', draft: true, prerelease: false },
    ],
  };
  expect(() => aggregateReleases(base)).toThrow(
    'changelog/0.1.1.json 没有对应的已发布稳定版',
  );
  expect(() =>
    aggregateReleases({
      ...base,
      releases: [release('0.1.0'), release('0.2.0')],
      published: [
        ...base.published,
        { tag_name: 'v0.1.1', draft: false, prerelease: false },
      ],
    }),
  ).toThrow('缺少 changelog/0.1.1.json');
  expect(() =>
    aggregateReleases({
      ...base,
      releases: [release('0.1.0'), release('0.2.0')],
      published: [
        { tag_name: 'v0.1.0', draft: false, prerelease: false },
        { tag_name: 'v0.1.0', draft: false, prerelease: false },
      ],
    }),
  ).toThrow('重复');
  expect(() =>
    aggregateReleases({
      ...base,
      releases: [release('0.1.0'), release('0.2.0')],
      published: [
        { tag_name: 'v0.1.0', draft: false, prerelease: false },
        { tag_name: 'v0.2.0', draft: false, prerelease: false },
      ],
    }),
  ).toThrow('已作为稳定版发布');
});

test('解析分页 gh api 输出', () => {
  expect(
    fetchPublishedReleases('TaterDoge/vadu', () =>
      [
        'v0.1.0\tfalse\tfalse',
        'v0.2.0\ttrue\tfalse',
        'v0.3.0\tfalse\ttrue',
      ].join('\n'),
    ),
  ).toEqual([
    { tag_name: 'v0.1.0', draft: false, prerelease: false },
    { tag_name: 'v0.2.0', draft: true, prerelease: false },
    { tag_name: 'v0.3.0', draft: false, prerelease: true },
  ]);
});

test('按类型和模块生成 Markdown，并合并额外说明', () => {
  const generated = renderReleaseNotes(release('0.2.0', [feature, fix]));
  expect(generated).toContain('## 0.2.0');
  expect(generated).toContain('### 新功能\n\n- 翻译窗口：支持对照译文');
  expect(generated).toContain('### 错误修复\n\n- 设置：修复设置保存');
  const manual = `${generated}\n## 额外说明\n\n手写补充\n`;
  expect(mergeReleaseNotes(generated, manual)).toBe(manual.trimEnd() + '\n');
  expect(mergeReleaseNotes(generated, '手写补充\n')).toContain(
    '## 额外说明\n\n手写补充',
  );
  expect(
    renderChangelog(
      [release('0.1.0'), release('0.2.0', [feature, fix])],
      [fix],
    ),
  ).toMatch(
    /# 更新日志\n\n## 未发布\n\n### 错误修复[\s\S]*## 0.2.0[\s\S]*## 0.1.0/,
  );
});

test('拒绝未登记的更新类型和模块', () => {
  expect(() =>
    assertKnownChanges(
      release('0.2.0', [{ ...feature, type: 'unknown' }]),
      'changelog/0.2.0.json',
    ),
  ).toThrow('未知类型 unknown');
  expect(() =>
    assertKnownChanges(
      release('0.2.0', [{ ...feature, scope: 'unknown' }]),
      'changelog/0.2.0.json',
    ),
  ).toThrow('未知模块 unknown');
});
