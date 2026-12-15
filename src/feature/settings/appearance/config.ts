import { hasFields } from '../../../lib/utils/record';
import { decodeOption, invalidConfig } from '../validation';

export const appearances = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
] as const;

export const accents = [
  { value: 'neutral', label: '默认色' },
  { value: 'blue', label: '蓝色' },
  { value: 'emerald', label: '翠绿' },
  { value: 'amber', label: '琥珀' },
  { value: 'rose', label: '玫红' },
  { value: 'violet', label: '紫色' },
] as const;

export const themeStyles = [
  { value: 'nsh-gallery', label: 'NSH Gallery' },
  { value: 'shadcn', label: 'shadcn/ui' },
  { value: 'solid-glass', label: 'Solid Glass' },
  { value: 'apple', label: 'Apple' },
  { value: 'material', label: 'Material' },
  { value: 'winui', label: 'WinUI 3' },
] as const;

export type AppearanceSettings = {
  mode: (typeof appearances)[number]['value'];
  accent: (typeof accents)[number]['value'];
  style: (typeof themeStyles)[number]['value'];
};

export const defaultAppearance: AppearanceSettings = {
  mode: 'system',
  accent: 'neutral',
  style: 'nsh-gallery',
};

export function decodeAppearance(value: unknown): AppearanceSettings {
  if (!hasFields(value, ['mode', 'accent', 'style'])) throw invalidConfig();
  return {
    mode: decodeOption(value.mode, appearances, '外观配置含有不支持的选项。'),
    accent: decodeOption(value.accent, accents, '外观配置含有不支持的选项。'),
    style: decodeOption(value.style, themeStyles, '外观配置含有不支持的选项。'),
  };
}
