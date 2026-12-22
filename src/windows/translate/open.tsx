import { batch, type Point } from 'nsh';
import { displays, Window } from 'nsh/desktop';
import { Selection } from 'vadu-pointer';

import { checkOnOpen } from '../../app/updater';
import type { LanguageCode } from '../../feature/language/catalog';
import { pointerPosition } from '../../feature/permissions/accessibility';
import { Settings } from '../../feature/settings';
import { defaultGeneral } from '../../feature/settings/general/config';
import { atPointer } from './position';
import {
  desktopTranslation,
  translateWindowId,
  type TranslationSubmission,
} from './translate-window-store';
import { TranslateWindow } from './TranslateWindow';

const windowMinSize = { width: 480, height: 0 };
const windowDefaultSize = { width: 480, height: 320 };
const { submission, ocr, pointerPermissionMissing } = desktopTranslation;

function launchTranslation(
  request?: TranslationSubmission,
  placement?: Point | 'center',
) {
  if (request) ocr()?.();
  // 获取 translate 窗口
  const translateWindow = Window.get(translateWindowId);
  // 获取 translate 窗口状态
  const windowState = translateWindow?.state();
  const isShow = windowState?.visible;
  const usePointer =
    !isShow && generalSettings().translatePosition === 'pointer';
  const position =
    placement === 'center'
      ? null
      : (placement ?? (usePointer ? pointerPosition() : null));
  if (!isShow || placement !== undefined) {
    pointerPermissionMissing.set(position === 'denied' && !ocr());
  }
  const point = position === 'denied' ? null : position;
  if (translateWindow && (!isShow || (point && placement))) {
    if (point) {
      translateWindow.setBounds({
        origin: atPointer(
          point,
          windowState?.bounds.size ?? windowDefaultSize,
          displays(),
        ),
      });
    } else translateWindow.center();
  }
  const window =
    translateWindow ??
    Window.open(
      () => (
        <TranslateWindow
          store={desktopTranslation}
          openingPosition={point ?? 'center'}
        />
      ),
      {
        id: translateWindowId,
        title: 'vadu 翻译',
        kind: 'panel',
        frame: 'none',
        transparent: true,
        backdrop: 'none',
        // 非 normal 层级让平铺窗口管理器跳过浮窗，避免被拉伸和挪位。
        level: 'floating',
        workspaces: 'all',
        defaultSize: windowDefaultSize,
        minSize: windowMinSize,
        sizeToContent: 'height',
        defaultPosition: point
          ? atPointer(point, windowDefaultSize, displays())
          : 'center',
        shadow: true,
      },
    );
  window.focus();
  if (request) submission.set(request);
  checkOnOpen('translate');
  return window;
}

export function openTranslateWindow() {
  const text = shortcutSelectionText();
  return launchTranslation(text ? { text } : undefined);
}

// 快捷键唤起时取走当前选区，避免隐藏后再次唤起覆盖新草稿。
function shortcutSelectionText() {
  if (!generalSettings().selectionShortcutPrefill) return;
  const selection = Selection.current();
  if (!selection) return;
  const taken = Selection.take(selection.id);
  if (taken?.text.trim()) return taken.text;
}

export function translateText(text: string, target?: LanguageCode) {
  if (text.trim())
    launchTranslation({ text, target, automaticLanguages: true });
}

// 截图到手后立即开窗；只给仍在等待这次识别的窗口交付结果。
export function beginOcrTranslation(signal: AbortSignal, cancel: () => void) {
  const cancelRequest = () => cancel();
  function finish(result?: TranslationSubmission) {
    signal.removeEventListener('abort', finishOnAbort);
    if (ocr() !== cancelRequest) return;
    batch(() => {
      ocr.set(null);
      if (result && !signal.aborted) submission.set(result);
    });
  }
  const finishOnAbort = () => finish();
  ocr.set(cancelRequest);
  signal.addEventListener('abort', finishOnAbort, { once: true });
  try {
    launchTranslation();
  } catch (error) {
    finish();
    throw error;
  }
  return finish;
}

export function openTranslationForSelection(text: string, anchor: Point) {
  if (!text.trim()) return;
  // 浮标锚点只决定指针模式的位置，居中模式仍按设置居中。
  const position = generalSettings().translatePosition;
  launchTranslation({ text }, position === 'pointer' ? anchor : 'center');
}

function generalSettings() {
  return Settings.current()?.general ?? defaultGeneral;
}
