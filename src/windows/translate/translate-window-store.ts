import { signal } from 'nsh';

import type { LanguageCode } from '../../languages';

export const translateWindowId = 'translate';

export type TranslationSubmission = {
  text: string;
  preserveLayout: boolean;
  target?: LanguageCode;
};

export function createTranslateWindowStore() {
  return {
    submission: signal<TranslationSubmission | null>(null),
    ocr: signal<(() => void) | null>(null),
    pointerPermissionMissing: signal(false),
    pinned: signal(false),
  };
}

export type TranslateWindowStore = ReturnType<
  typeof createTranslateWindowStore
>;

// 快捷键、划词和 OCR 可在浮窗挂载前提交请求。
export const desktopTranslation = createTranslateWindowStore();

export function toggleTranslatePin() {
  desktopTranslation.pinned.update((pinned) => !pinned);
}
