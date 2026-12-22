import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import {
  compareVersion,
  scopes,
  types,
  validateRelease,
} from '../src/feature/updater/changelog.ts';

const VERSION_FILE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)\.json$/;
const VERSION_TAG = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function label(names, id) {
  return Object.hasOwn(names, id) ? names[id] : id;
}

export function readReleases(dir = 'changelog') {
  const releases = readdirSync(dir)
    .filter((name) => VERSION_FILE.test(name))
    .map((name) => {
      const path = join(dir, name);
      let value;
      try {
        value = JSON.parse(readFileSync(path, 'utf8'));
      } catch {
        throw Error(`${path} 不是有效 JSON`);
      }
      const release = validateRelease(value);
      if (`${release.version}.json` !== name)
        throw Error(`${path} 的版本号与文件名不一致`);
      return release;
    })
    .sort((a, b) => compareVersion(a.version, b.version));

  const versions = new Set();
  for (const { version } of releases) {
    if (versions.has(version)) throw Error(`changelog 中版本 ${version} 重复`);
    versions.add(version);
  }
  if (!releases.length) throw Error(`${dir}/ 中没有版本记录`);
  return releases;
}

export function readCurrent(dir = 'changelog') {
  const path = join(dir, 'current.json');
  let value;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw Error(`${path} 不是有效 JSON`);
  }
  return validateRelease(value);
}

export function readUnreleased(dir = 'changelog') {
  const path = join(dir, 'unreleased.json');
  let value;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw Error(`${path} 不是有效 JSON`);
  }
  if (!isRecord(value) || !Array.isArray(value.changes))
    throw Error(`${path} 必须只包含 changes 数组`);
  if ('version' in value) throw Error(`${path} 不能包含 version`);
  if (!value.changes.length) return [];
  const release = validateRelease({ version: '0.0.0', changes: value.changes });
  return release.changes;
}

export function assertKnownChanges(release, source) {
  release.changes.forEach((change, index) => {
    if (!Object.hasOwn(types, change.type))
      throw Error(
        `${source} 第 ${index + 1} 条使用了未知类型 ${change.type}，请在 types 中登记`,
      );
    if (!Object.hasOwn(scopes, change.scope))
      throw Error(
        `${source} 第 ${index + 1} 条使用了未知模块 ${change.scope}，请在 scopes 中登记`,
      );
  });
}

// 发布门禁：客户端允许未知 type/scope 以便向前兼容，仓库内数据仍必须全部登记。
export function checkChangelog({ dir = 'changelog', config, version }) {
  const releases = readReleases(dir);
  const latest = releases.at(-1);
  if (version && latest.version !== version)
    throw Error(`changelog 最新版本 ${latest.version} 与 ${version} 不一致`);
  if (config && latest.version !== config.version)
    throw Error(
      `nsh.json 版本 ${config.version} 与 changelog 最新版本 ${latest.version} 不一致`,
    );
  const current = readCurrent(dir);
  if (current.version !== latest.version)
    throw Error(`changelog/current.json 应为 ${latest.version}`);
  if (JSON.stringify(current) !== JSON.stringify(latest))
    throw Error(
      `changelog/current.json 与 changelog/${latest.version}.json 不一致`,
    );
  const unreleased = readUnreleased(dir);
  for (const release of releases)
    assertKnownChanges(release, `changelog/${release.version}.json`);
  assertKnownChanges(
    { version: latest.version, changes: unreleased },
    'changelog/unreleased.json',
  );
  return { releases, current, unreleased };
}

function groupsFor(changes) {
  const order = Object.keys(types);
  const groups = new Map();
  for (const change of changes) {
    if (!groups.has(change.type)) groups.set(change.type, []);
    groups.get(change.type).push(change);
  }
  return [...groups]
    .sort(([left], [right]) => {
      const a = Object.hasOwn(types, left) ? order.indexOf(left) : order.length;
      const b = Object.hasOwn(types, right)
        ? order.indexOf(right)
        : order.length;
      return a - b;
    })
    .map(([type, changes]) => ({ type, changes }));
}

function renderGroups(changes) {
  return groupsFor(changes)
    .map(({ type, changes }) => {
      const items = changes
        .map(
          (change) =>
            `- ${label(scopes, change.scope)}：${change.description.trim()}`,
        )
        .join('\n');
      return `### ${label(types, type)}\n\n${items}`;
    })
    .join('\n\n');
}

export function renderReleaseNotes(release) {
  return `## ${release.version}\n\n${renderGroups(release.changes)}\n`;
}

// docs/releases/v<版本>.md 可预先写入额外说明；prepare 生成的正文放在前面。
export function mergeReleaseNotes(generated, extra = '') {
  const body = generated.trim();
  const manual = extra.trim();
  if (!manual) return `${body}\n`;
  // 文件已包含生成正文时不重复加“额外说明”标题，保留手写追加内容。
  if (manual.startsWith(body)) return `${manual}\n`;
  return `${body}\n\n## 额外说明\n\n${manual}\n`;
}

export function renderChangelog(releases, unreleased) {
  const sections = ['# 更新日志', '## 未发布'];
  sections.push(unreleased.length ? renderGroups(unreleased) : '_暂无。_');
  for (const release of [...releases].sort((a, b) =>
    compareVersion(b.version, a.version),
  ))
    sections.push(`## ${release.version}`, renderGroups(release.changes));
  return `${sections.join('\n\n')}\n`;
}

export function aggregateReleases({ releases, published, current }) {
  const local = new Map();
  for (const release of releases) {
    if (local.has(release.version))
      throw Error(`changelog 中版本 ${release.version} 重复`);
    local.set(release.version, release);
  }
  if (!local.has(current)) throw Error(`缺少 changelog/${current}.json`);

  const stable = new Set();
  const excluded = new Set();
  for (const item of published) {
    if (item.draft || item.prerelease) {
      if (typeof item.tag_name === 'string' && VERSION_TAG.test(item.tag_name))
        excluded.add(item.tag_name.slice(1));
      continue;
    }
    if (typeof item.tag_name !== 'string' || !VERSION_TAG.test(item.tag_name))
      throw Error(`已发布的稳定版标签 ${item.tag_name} 不是 vX.Y.Z`);
    const version = item.tag_name.slice(1);
    if (compareVersion(version, current) > 0) continue;
    if (stable.has(version))
      throw Error(`GitHub Release 中版本 ${version} 重复`);
    stable.add(version);
  }
  if (stable.has(current))
    throw Error(`版本 ${current} 已作为稳定版发布，不能重复发布`);
  for (const version of stable) {
    if (!local.has(version))
      throw Error(
        `已发布的稳定版 ${version} 缺少 changelog/${version}.json，不能静默漏版`,
      );
  }
  for (const release of releases) {
    if (release.version === current) continue;
    if (compareVersion(release.version, current) > 0) continue;
    if (!stable.has(release.version) && !excluded.has(release.version))
      throw Error(
        `changelog/${release.version}.json 没有对应的已发布稳定版 GitHub Release`,
      );
  }

  return {
    releases: releases
      .filter(({ version }) => version === current || stable.has(version))
      .sort((a, b) => compareVersion(a.version, b.version)),
  };
}

export function fetchPublishedReleases(
  repo,
  run = (...args) => execFileSync(...args),
) {
  const output = run(
    'gh',
    [
      'api',
      `repos/${repo}/releases`,
      '--paginate',
      '--jq',
      '.[] | [.tag_name, (.draft | tostring), (.prerelease | tostring)] | @tsv',
    ],
    { encoding: 'utf8' },
  );
  return output
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const [tag_name, draft, prerelease] = line.split('\t');
      return {
        tag_name,
        draft: draft === 'true',
        prerelease: prerelease === 'true',
      };
    });
}

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0) {
    if (fallback !== undefined) return fallback;
    throw Error(`缺少 --${name} 参数`);
  }
  const value = process.argv[index + 1];
  if (!value) throw Error(`缺少 --${name} 参数`);
  return value;
}

function write(path, content) {
  mkdirSync(dirname(path) || '.', { recursive: true });
  writeFileSync(path, content);
}

if (import.meta.main) {
  const config = JSON.parse(readFileSync('nsh.json', 'utf8'));
  if (process.argv.includes('--check')) {
    const { releases } = checkChangelog({ config });
    console.log(
      `已校验 ${releases.length} 个版本记录，当前 ${config.version}，类型和模块均已登记`,
    );
  } else {
    const version = option('version');
    const repo = option('repo');
    const notes = option('notes', '');
    const json = option('json');
    const markdown = option('markdown');
    if (config.version !== version)
      throw Error(`--version ${version} 与 nsh.json 版本不一致`);
    const { releases } = checkChangelog({ config, version });
    const release = releases.find((item) => item.version === version);
    if (!release) throw Error(`缺少 changelog/${version}.json`);
    const aggregate = aggregateReleases({
      releases,
      published: fetchPublishedReleases(repo),
      current: version,
    });
    const generated = renderReleaseNotes(release);
    const extra = notes && existsSync(notes) ? readFileSync(notes, 'utf8') : '';
    write(json, `${JSON.stringify(aggregate)}\n`);
    write(markdown, mergeReleaseNotes(generated, extra));
    console.log(
      `已生成 ${aggregate.releases.length} 个版本的更新说明和 GitHub Release 正文`,
    );
  }
}
