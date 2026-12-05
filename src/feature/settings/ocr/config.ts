import { hasFields, invalidConfig } from '../validation';

export type OcrSettings = {
  preserveLayout: boolean;
};

export const defaultOcr: OcrSettings = { preserveLayout: true };

const badOcr = '识别配置格式无效。';

export function decodeOcr(value: unknown): OcrSettings {
  if (!hasFields(value, ['preserveLayout'])) throw invalidConfig(badOcr);
  if (typeof value.preserveLayout !== 'boolean') throw invalidConfig(badOcr);
  return { preserveLayout: value.preserveLayout };
}
