import { hasFields, invalidConfig } from '../validation';

export const translatePositions = [
  { value: 'center', label: '屏幕居中' },
  { value: 'pointer', label: '鼠标位置' },
] as const;

export type GeneralSettings = {
  translatePosition: (typeof translatePositions)[number]['value'];
};

export const defaultGeneral: GeneralSettings = {
  translatePosition: 'center',
};

export function decodeGeneral(value: unknown): GeneralSettings {
  if (!hasFields(value, ['translatePosition'])) throw invalidConfig();
  const option = translatePositions.find(
    (item) => item.value === value.translatePosition,
  );
  if (!option) throw invalidConfig('通用配置含有不支持的选项，原配置已保留。');
  return { translatePosition: option.value };
}
