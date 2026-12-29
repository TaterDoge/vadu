import { batch, type Point } from 'nsh';
import { displays, Window } from 'nsh/desktop';
import { Selection } from 'vadu-pointer';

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
import { placeOnX11 } from './x11';

const windowMinSize = { width: 480, height: 0 };
const windowDefaultSize = { width: 480, height: 320 };
const { submission, ocr, pointerPermissionMissing } = desktopTranslation;

function launchTranslation(
  request?: TranslationSubmission,
  placement?: Point | 'center',
) {
  if (request) ocr()?.();
  const translateWindow = Window.get(translateWindowId);
  const windowState = translateWindow?.state();
  const visible = windowState?.visible;
  const usePointer =
    !visible && generalSettings().translatePosition === 'pointer';
  const position =
    placement === 'center'
      ? null
      : (placement ?? (usePointer ? pointerPosition() : null));
  if (!visible || placement !== undefined) {
    pointerPermissionMissing.set(position === 'denied' && !ocr());
  }
  const point = position === 'denied' ? null : position;
  const origin = point
    ? atPointer(
        point,
        windowState?.bounds.size ?? windowDefaultSize,
        displays(),
      )
    : null;
  if (translateWindow && origin) translateWindow.setBounds({ origin });
  else if (translateWindow && !visible) translateWindow.center();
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
        defaultPosition: origin ?? 'center',
        shadow: true,
      },
    );
  window.focus();
  if (origin) placeOnX11(window, false, origin);
  if (request) submission.set(request);
  return window;
}

export function openTranslateWindow() {
  const text = shortcutSelectionText();
  return launchTranslation(text ? { text } : undefined);
}

// 快捷键独立于浮标监听，键盘划选也可带入。
function shortcutSelectionText() {
  if (!generalSettings().selectionShortcutPrefill) return;
  const text = Selection.shortcutText();
  if (text?.trim()) return text;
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
