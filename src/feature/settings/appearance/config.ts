import { platform } from 'nsh';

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
  { value: 'shadcn', label: 'shadcn/ui' },
  { value: 'apple', label: 'Apple' },
  { value: 'winui', label: 'WinUI 3' },
] as const;

export const toastPositions = [
  { value: 'top-left', label: '左上角', side: 'start', align: 'start' },
  { value: 'top-center', label: '顶部居中', side: 'start', align: 'center' },
  { value: 'top-right', label: '右上角', side: 'start', align: 'end' },
  { value: 'bottom-left', label: '左下角', side: 'end', align: 'start' },
  { value: 'bottom-center', label: '底部居中', side: 'end', align: 'center' },
  { value: 'bottom-right', label: '右下角', side: 'end', align: 'end' },
] as const;

export type AppearanceSettings = {
  toastPosition: (typeof toastPositions)[number]['value'];
  mode: (typeof appearances)[number]['value'];
  accent: (typeof accents)[number]['value'];
  style: (typeof themeStyles)[number]['value'];
};

export const defaultAppearance: AppearanceSettings = {
  toastPosition: 'top-center',
  mode: 'system',
  accent: 'neutral',
  style:
    platform.os === 'macos'
      ? 'apple'
      : platform.os === 'windows'
        ? 'winui'
        : 'shadcn',
};

export function decodeAppearance(value: unknown): AppearanceSettings {
  if (!hasFields(value, ['mode', 'accent', 'style', 'toastPosition']))
    throw invalidConfig();
  return {
    toastPosition: decodeOption(
      value.toastPosition,
      toastPositions,
      '通知位置无效。',
    ),
    mode: decodeOption(value.mode, appearances, '外观配置含有不支持的选项。'),
    accent: decodeOption(value.accent, accents, '外观配置含有不支持的选项。'),
    style: decodeOption(value.style, themeStyles, '外观配置含有不支持的选项。'),
  };
}
