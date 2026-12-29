import { isRecord } from '../../../lib/utils/record';
import { decodeOption, invalidConfig } from '../validation';

export const thinkingPresets = [
  { value: 'combined', title: '组合关闭（默认）' },
  { value: 'auto', title: '按模型能力匹配' },
  { value: 'default', title: '不添加参数' },
  { value: 'none', title: '关闭 · none' },
  { value: 'minimal', title: '最低 · minimal' },
  { value: 'low', title: '低 · low' },
  { value: 'medium', title: '中 · medium' },
  { value: 'high', title: '高 · high' },
  { value: 'xhigh', title: '极高 · xhigh' },
  { value: 'max', title: '最高 · max' },
  { value: 'thinking', title: '关闭 · thinking.type' },
  { value: 'enable', title: '关闭 · enable_thinking' },
  { value: 'router', title: '关闭 · OpenRouter' },
  { value: 'template', title: '关闭 · vLLM' },
] as const;
export type ThinkingPreset = (typeof thinkingPresets)[number]['value'];
export type ModelThinking = Record<string, ThinkingPreset>;

// 任意合法模型 ID 都可能与 Object 原型属性同名。
export function thinkingForModel(
  map: ModelThinking | undefined,
  model: string,
): ThinkingPreset {
  return map && Object.hasOwn(map, model) ? map[model] : 'combined';
}

export function decodeModelThinking(
  value: unknown,
  models: string[],
): ModelThinking | undefined {
  if (value === undefined) return;
  if (!isRecord(value)) throw invalidConfig('模型思考选项须为对象。');
  const selected = new Set(models);
  const entries = Object.entries(value)
    .map(
      ([id, preset]) =>
        [
          id,
          decodeOption(preset, thinkingPresets, '模型思考选项无效。'),
        ] as const,
    )
    .filter(([id, preset]) => selected.has(id) && preset !== 'combined');
  return entries.length ? Object.fromEntries(entries) : undefined;
}
