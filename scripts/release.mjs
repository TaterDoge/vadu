import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

function parts(version) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version))
    throw Error('需要三段数字版本号');
  const values = version.split('.').map(Number);
  if (!values.every(Number.isSafeInteger)) throw Error('版本号超出范围');
  return values;
}

export function nextVersion(current, target) {
  const base = parts(current);
  const index = ['major', 'minor', 'patch'].indexOf(target);
  const next =
    index < 0
      ? parts(target)
      : base.map((n, i) => (i < index ? n : i === index ? n + 1 : 0));
  const changed = next.findIndex((n, i) => n !== base[i]);
  if (changed < 0 || next[changed] < base[changed])
    throw Error('目标版本必须高于当前版本');
  return parts(next.join('.')).join('.');
}

export function prepare(
  target,
  preview,
  run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' }),
) {
  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8' }).trim();
  const path = 'nsh.json';
  const original = readFileSync(path, 'utf8');
  const { version, build } = JSON.parse(original);
  const next = nextVersion(version, target);
  if (
    !Number.isSafeInteger(build) ||
    build < 0 ||
    !Number.isSafeInteger(build + 1)
  )
    throw Error('构建号无效');
  if (git('tag', '--list', `v${next}`)) throw Error('本地标签已存在');
  console.log(`${version} (${build}) → ${next} (${build + 1})`);
  if (preview) return;
  if (git('status', '--porcelain'))
    throw Error('请先提交或暂存到 stash，保持工作树干净');
  const updated = original
    .replace(/^(  "version": )"[^"]+"/m, `$1"${next}"`)
    .replace(/^(  "build": )\d+/m, (_, prefix) => prefix + (build + 1));
  const check = JSON.parse(updated);
  if (check.version !== next || check.build !== build + 1)
    throw Error('无法更新 nsh.json，请检查格式');
  writeFileSync(path, updated);
  try {
    run('nsh', 'check');
    run('nsh', 'test');
  } catch (error) {
    if (readFileSync(path, 'utf8') === updated) writeFileSync(path, original);
    throw error;
  }
  console.log(
    `核对 git diff，更新 CHANGELOG.md 后提交并完成构建验收。\ngit tag -a v${next} -m 'Vadu ${next}'\ngit push origin v${next}`,
  );
}

if (import.meta.main) {
  const [target, flag, ...rest] = process.argv.slice(2);
  if (!target || (flag && flag !== '--dry-run') || rest.length)
    throw Error('bun scripts/release.mjs patch|minor|major|X.Y.Z [--dry-run]');
  prepare(target, flag === '--dry-run');
}
