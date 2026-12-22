import { isRecord } from '../../lib/utils/record';

export const types = {
  breaking: '重要变更',
  security: '安全更新',
  feature: '新功能',
  improvement: '改进',
  performance: '性能优化',
  fix: '错误修复',
} as const;
export const scopes = {
  translation: '翻译窗口',
  selection: '划词翻译',
  ocr: '截图翻译',
  dictionary: '单词词典',
  sentence: '长难句分析',
  speech: '语音朗读',
  providers: '服务商',
  prompts: '提示词',
  shortcuts: '快捷键',
  appearance: '外观',
  settings: '设置',
  backup: '备份恢复',
  updater: '应用更新',
  system: '系统集成',
  other: '其他',
} as const;
export type Change = { type: string; scope: string; description: string };
export type Release = { version: string; changes: Change[] };

function parts(version: string) {
  if (
    typeof version !== 'string' ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)
  )
    throw Error('需要三段数字版本号');
  const result = version.split('.').map(Number);
  if (!result.every(Number.isSafeInteger)) throw Error('版本号超出范围');
  return result;
}
export function compareVersion(a: string, b: string) {
  const left = parts(a),
    right = parts(b);
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}
export function validateRelease(value: unknown): Release {
  if (
    !isRecord(value) ||
    typeof value.version !== 'string' ||
    !Array.isArray(value.changes) ||
    !value.changes.length
  )
    throw Error('缺少版本号或更新条目');
  parts(value.version);
  const changes = value.changes.map((entry: unknown) => {
    if (!isRecord(entry)) throw Error('无效的更新条目');
    const { type, scope, description } = entry;
    if (
      typeof type !== 'string' ||
      !type.trim() ||
      typeof scope !== 'string' ||
      !scope.trim() ||
      typeof description !== 'string' ||
      !description.trim()
    )
      throw Error('更新类型、模块和说明不能为空');
    return { type, scope, description };
  });
  return { version: value.version, changes };
}

// 客户端用已安装版本作下界，跳过提醒或已经下载的版本仍然要算入。
export function pendingReleases(
  notes: string,
  current: string,
  latest: string,
) {
  const data: unknown = JSON.parse(notes);
  if (!isRecord(data) || !Array.isArray(data.releases))
    throw Error('更新清单无效');
  const versions = new Set<string>();
  const releases = data.releases.map(validateRelease);
  for (const { version } of releases) {
    if (versions.has(version)) throw Error('更新版本重复');
    versions.add(version);
  }
  if (
    !versions.has(latest) ||
    !versions.has(current) ||
    compareVersion(latest, current) <= 0
  )
    throw Error('更新记录不完整');
  return releases
    .filter(
      ({ version }) =>
        compareVersion(version, current) > 0 &&
        compareVersion(version, latest) <= 0,
    )
    .sort((a, b) => compareVersion(b.version, a.version));
}

export type Section = {
  id: string;
  label: string;
  count: number;
  modules: {
    id: string;
    label: string;
    items: { version: string; description: string }[];
  }[];
};
function label(names: Record<string, string>, id: string) {
  return Object.hasOwn(names, id) ? names[id] : id;
}
export function groupChanges(releases: Release[]): Section[] {
  const groups = new Map<string, Section>();
  for (const { version, changes } of releases) {
    for (const { type, scope, description } of changes) {
      let group = groups.get(type);
      if (!group) {
        group = { id: type, label: label(types, type), count: 0, modules: [] };
        groups.set(type, group);
      }
      let module = group.modules.find((item) => item.id === scope);
      if (!module) {
        module = { id: scope, label: label(scopes, scope), items: [] };
        group.modules.push(module);
      }
      module.items.push({ version, description });
      group.count++;
    }
  }
  const order = Object.keys(types);
  const rank = (id: string) =>
    Object.hasOwn(types, id) ? order.indexOf(id) : order.length;
  return [...groups.values()].sort((a, b) => rank(a.id) - rank(b.id));
}
