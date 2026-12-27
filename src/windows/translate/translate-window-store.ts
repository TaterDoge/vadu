import { signal } from 'nsh';

import type { LanguageCode } from '../../feature/language/catalog';

export const translateWindowId = 'translate';

export type TranslationSubmission = {
  text: string;
  target?: LanguageCode;
  automaticLanguages?: boolean;
};

export function createTranslateWindowStore() {
  return {
    submission: signal<TranslationSubmission | null>(null),
    ocr: signal<(() => void) | null>(null),
    pointerPermissionMissing: signal(false),
    pinned: signal(false),
    copyTranslation: (): void => {},
  };
}

export type TranslateWindowStore = ReturnType<
  typeof createTranslateWindowStore
>;

// 桌面入口可在浮窗挂载前提交请求。
export const desktopTranslation = createTranslateWindowStore();

export function toggleTranslatePin() {
  desktopTranslation.pinned.update((pinned) => !pinned);
}
