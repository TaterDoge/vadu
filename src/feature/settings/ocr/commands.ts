import { updateSettings } from '../store';
import { invalidConfig } from '../validation';

export function setOcrPreserveLayout(preserveLayout: boolean) {
  if (typeof preserveLayout !== 'boolean') {
    throw invalidConfig('识别布局设置无效。');
  }
  return updateSettings((settings) => {
    settings.ocr = { ...settings.ocr, preserveLayout };
  });
}
