import { ArrowRight, ArrowUpToLine, Languages } from 'lucide';
import {
  batch,
  cleanup,
  effect,
  type InputRef,
  type Point,
  Scroll,
  signal,
  Text,
  untracked,
  View,
  type ViewRef,
} from 'nsh';
import { currentWindow, displays, Window } from 'nsh/desktop';
import { Selection } from 'vadu-pointer';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, RoundButton } from '@/components/ui/button';
import {
  Empty,
  EMPTY_ICON,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import { pointerPosition } from '../../feature/permissions/accessibility';
import {
  providerConnectionsSupported,
  Settings,
  settingsErrorMessage,
} from '../../feature/settings';
import '../../feature/settings/appearance/theme';
import {
  defaultGeneral,
  resolveAutomaticTarget,
} from '../../feature/settings/general/config';
import { isLanguage, type LanguageCode, languages } from '../../languages';
import { openSettings } from '../settings/open';
import { LanguagePicker } from './components/LanguagePicker';
import { TranslateInput } from './components/TranslateInput';
import { TranslateResult } from './components/TranslateResult';
import {
  pinned,
  toolbarHeight,
  TranslateTopBar,
} from './components/TranslateTopBar';
import { useLanguageDetection } from './hooks/use-language-detection';
import { useTranslationScroll } from './hooks/use-translation-scroll';
import { useTranslationSessions } from './hooks/use-translation-sessions';
import { useTranslationSpeech } from './hooks/use-translation-speech';
import { atPointer } from './position';

const translateWindowId = 'translate';
const windowMinSize = { width: 480, height: 0 };
const windowDefaultSize = { width: 480, height: 320 };
type TranslationSubmission = {
  text: string;
  preserveLayout: boolean;
  target?: LanguageCode;
};
const requestedText = signal<TranslationSubmission | null>(null);
const requestedOcr = signal<(() => void) | null>(null);
const pointerPermissionMissing = signal(false);
const sourceSpeechId = Symbol('source-speech');

type LanguageSide = 'source' | 'target';

export function TranslateWindow(
  props: { openingPosition?: Point | 'center' } = {},
) {
  let openingPosition = props.openingPosition;
  const openingHeight = signal<number>();
  let inputRef: InputRef | undefined;
  let workspaceRef: ViewRef | undefined;
  const window = currentWindow();
  const source = signal('');
  const sourcePreserveLayout = signal(false);
  const target = signal<LanguageCode>(defaultGeneral.defaultTargetLanguage);
  const languagePicker = signal<LanguageSide | null>(null);
  const detection = useLanguageDetection(() => source());
  const speech = useTranslationSpeech();
  const translation = useTranslationSessions(speech);
  const { sessions, available, pending, hasResults } = translation;
  const viewport = useTranslationScroll(
    pending,
    () => {
      for (const session of sessions()) session.result();
    },
    () => inputRef?.focus(),
  );
  const settingsLoaded = signal(false);
  const configError = signal('');
  const submission =
    window.id === translateWindowId
      ? requestedText
      : signal<TranslationSubmission | null>(null);
  const ocr =
    window.id === translateWindowId
      ? requestedOcr
      : signal<(() => void) | null>(null);
  let mounted = true;
  let wasVisible = false;
  let syncedDefaultTarget: LanguageCode | null = null;
  // 上次自动选出的目标只用于显示，不能成为下一次提交的手动选择。
  let selectedTarget: LanguageCode | null = null;

  function setLanguagePicker(side: LanguageSide, open: boolean) {
    if (open) languagePicker.set(side);
    else if (languagePicker() === side) languagePicker.set(null);
  }

  function stopActivity() {
    viewport.onWheel();
    languagePicker.set(null);
    submission.set(null);
    ocr()?.();
    translation.stop();
  }

  function updateSource(text: string, preserveLayout = false) {
    if (text === source()) {
      sourcePreserveLayout.set(preserveLayout);
      return;
    }
    speech.stop(sourceSpeechId);
    batch(() => {
      source.set(text);
      sourcePreserveLayout.set(preserveLayout);
      detection.schedule(text);
    });
  }

  function clearResults() {
    submission.set(null);
    translation.clear();
  }

  function translate(
    text: string,
    preserveLayout = false,
    targetOverride?: LanguageCode,
  ) {
    const ready = available();
    if (configError() || !ready.length) return;
    languagePicker.set(null);
    speech.stop();
    const selectedSource = detection.sourceLanguage();
    const from =
      selectedSource === 'auto' ? detection.detect(text) : selectedSource;
    const language =
      targetOverride ??
      selectedTarget ??
      resolveAutomaticTarget(
        from,
        Settings.current()?.general ?? defaultGeneral,
      );
    viewport.onWheel();
    batch(() => {
      target.set(language);
      viewport.atBottom.set(true);
      for (const session of ready)
        session.submit(from ?? 'auto', language, text, preserveLayout);
    });
  }

  void Settings.read()
    .catch((cause) => {
      if (mounted) {
        configError.set(
          settingsErrorMessage(cause, '无法读取翻译服务商配置。'),
        );
      }
    })
    .then(() => {
      if (mounted) settingsLoaded.set(true);
    });

  effect(() => {
    const defaultTarget = Settings.current()?.general.defaultTargetLanguage;
    if (!defaultTarget || defaultTarget === syncedDefaultTarget) return;
    syncedDefaultTarget = defaultTarget;
    selectedTarget = null;
    target.set(defaultTarget);
  });

  // 等浮窗显示且配置加载后再处理请求，隐藏时丢弃未处理的请求。
  effect(() => {
    const visible = window.state()?.visible === true;
    if (!visible && wasVisible) {
      openingPosition = undefined;
      untracked(stopActivity);
    }
    wasVisible = visible;
    if (!visible || !settingsLoaded()) return;

    const request = submission();
    if (request === null) return;
    untracked(() => {
      submission.set(null);
      if (request.target) {
        selectedTarget = null;
        target.set(request.target);
      }
      updateSource(request.text, request.preserveLayout);
      translate(request.text, request.preserveLayout, request.target);
    });
  });

  // sizeToContent 保留初始顶边；等首轮内容布局与原生外框同步后，只校正这一次。
  effect(() => {
    if (openingPosition === undefined || !settingsLoaded()) return;
    const height = openingHeight();
    const state = window.state();
    if (
      !height ||
      !state?.visible ||
      state.mode !== 'normal' ||
      Math.abs(state.contentBounds.size.height - height) > 1
    )
      return;
    const position = openingPosition;
    openingPosition = undefined;
    if (position === 'center') window.center();
    else
      window.setBounds({
        origin: atPointer(position, state.bounds.size, displays()),
      });
  });

  cleanup(window.on('close', stopActivity));
  cleanup(() => {
    mounted = false;
    submission.set(null);
    ocr()?.();
    translation.cancel();
    pinned.set(false);
  });

  // 上限取所在屏幕可用高度，屏幕未知时不限制，交给窗口测量。
  function screenContentHeight() {
    const height = window.state()?.display?.visibleBounds.size.height;
    return height && height > toolbarHeight
      ? height - toolbarHeight
      : undefined;
  }

  cleanup(
    window.on('boundsChange', async () => {
      // 内容高度不变时，NSH 的 sizeToContent 不会校正手动拉伸后的窗口。
      const layout =
        window.id === translateWindowId ? await workspaceRef?.measure() : null;
      const state = window.state();
      if (!state || state.mode !== 'normal' || state.minimized) return;
      const { bounds, contentBounds, display } = state;
      const contentHeight = contentBounds.size.height;
      const extraHeight =
        contentHeight -
        (layout ? Math.ceil(layout.bounds.size.height) : contentHeight);
      // 保留布局与原生窗口之间不到一个点的舍入差异。
      const height =
        Math.abs(extraHeight) > 1
          ? bounds.size.height - extraHeight
          : undefined;
      const area = display?.visibleBounds;
      const y = area
        ? Math.max(
            area.origin.y,
            area.origin.y + area.size.height - (height ?? bounds.size.height),
          )
        : bounds.origin.y;
      if (height !== undefined || bounds.origin.y > y) {
        window.setBounds({
          size: height === undefined ? undefined : { height },
          origin: bounds.origin.y > y ? { y } : undefined,
        });
      }
    }),
  );

  cleanup(
    window.on('focusChange', ({ focused }) => {
      if (focused) {
        inputRef?.focus();
        return;
      }
      viewport.onWheel();
      languagePicker.set(null);
      if (!pinned()) window.hide();
    }),
  );

  return (
    <View
      ref={(node) => {
        workspaceRef = node;
      }}
      onLayout={({ bounds }) => {
        if (openingPosition !== undefined)
          openingHeight.set(bounds.size.height);
      }}
      testID="translation-workspace"
      role="region"
      accessibilityLabel="翻译工作台"
      class="min-w-0 flex-1 overflow-hidden rounded-xl bg-background text-foreground"
      // 按当前窗口宽度测量内容，让译文在结果区内换行。
      style={{ maxWidth: window.state()?.contentBounds.size.width }}
    >
      <TranslateTopBar />
      <Scroll
        testID="translation-results"
        role="region"
        accessibilityLabel="翻译结果"
        ref={viewport.setScrollRef}
        onWheel={viewport.onWheel}
        onScrollDragStart={viewport.onScrollDragStart}
        onScroll={viewport.onScroll}
        // 上限取所在屏幕可用高度，屏幕未知时不限制，交给窗口测量。
        style={{
          flexGrow: 1,
          flexShrink: 1,
          maxHeight: screenContentHeight(),
        }}
        contentClass="gap-2 px-2"
      >
        <If
          when={
            window.id === translateWindowId &&
            pointerPermissionMissing() &&
            !ocr()
          }
        >
          <Alert testID="translation-pointer-permission" style={{ padding: 8 }}>
            <AlertDescription>
              未授予辅助功能权限，已居中打开。可在设置 → 权限中授权。
            </AlertDescription>
          </Alert>
        </If>
        <TranslateInput
          inputRef={(node) => {
            inputRef = node;
          }}
          value={source()}
          readonly={pending()}
          hasResults={hasResults()}
          recognizing={ocr() !== null}
          speech={speech.controls(
            sourceSpeechId,
            source(),
            detection.resolved(),
          )}
          onChange={(text) => {
            ocr()?.();
            updateSource(text);
          }}
          onClear={clearResults}
          onSubmit={(text) => {
            if (!pending() && text.trim()) {
              ocr()?.();
              submission.set({ text, preserveLayout: sourcePreserveLayout() });
            }
          }}
        />
        <View class="shrink-0 flex-row items-center gap-2">
          <LanguagePicker
            open={languagePicker() === 'source'}
            onOpenChange={(open) => setLanguagePicker('source', open)}
            items={detection.items()}
            value={detection.sourceLanguage()}
            onChange={(value) => {
              if (value !== 'auto' && !isLanguage(value)) return;
              speech.stop(sourceSpeechId);
              detection.select(value);
            }}
            disabled={pending()}
            testID="translation-source-language"
            accessibilityLabel="源语言"
          />
          <Icon icon={ArrowRight} size={14} tint={colors.mutedForeground} />
          <LanguagePicker
            open={languagePicker() === 'target'}
            onOpenChange={(open) => setLanguagePicker('target', open)}
            items={languages}
            value={target()}
            onChange={(value) => {
              if (!isLanguage(value)) return;
              selectedTarget = value;
              target.set(value);
            }}
            disabled={pending()}
            testID="translation-language"
            accessibilityLabel="目标语言"
          />
        </View>
        <View class="gap-2 pb-4" ref={viewport.setResultsRef}>
          <If when={configError()}>
            <Alert variant="destructive" style={{ padding: 4 }}>
              <AlertDescription>{configError()}</AlertDescription>
            </Alert>
          </If>
          <If when={settingsLoaded() && !configError() && !sessions().length}>
            <If
              when={providerConnectionsSupported}
              else={
                <Text class="px-2 pt-2 text-sm text-muted-foreground">
                  当前平台不支持服务商连接。
                </Text>
              }
            >
              <Empty
                class="rounded-lg border border-border"
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  padding: 12,
                  gap: 12,
                }}
              >
                <EmptyHeader style={{ flex: 1, flexDirection: 'row' }}>
                  <EmptyMedia
                    variant="icon"
                    style={{ marginBottom: 0, flexShrink: 0 }}
                  >
                    <Icon
                      icon={Languages}
                      size={EMPTY_ICON}
                      tint={colors.foreground}
                    />
                  </EmptyMedia>
                  <View class="min-w-0 flex-1 gap-1">
                    <EmptyTitle style={{ textAlign: 'left' }}>
                      尚未配置翻译服务
                    </EmptyTitle>
                    <EmptyDescription style={{ textAlign: 'left' }}>
                      在「服务商」中启用服务并保存模型。
                    </EmptyDescription>
                  </View>
                </EmptyHeader>
                <EmptyContent style={{ width: 'auto', flexShrink: 0 }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    accessibilityLabel="前往设置"
                    onPress={openSettings}
                  >
                    前往设置
                  </Button>
                </EmptyContent>
              </Empty>
            </If>
          </If>
          <Each of={sessions()} key={(session) => session.profile().id}>
            {(session) => (
              <TranslateResult
                session={session()}
                pending={pending()}
                speech={speech}
              />
            )}
          </Each>
        </View>
      </Scroll>
      <If when={viewport.showBackToTop()}>
        <RoundButton
          variant="secondary"
          size="lg"
          icon={ArrowUpToLine}
          accessibilityLabel="回到顶部"
          style={{ position: 'absolute', right: 16, bottom: 8, zIndex: 1 }}
          onPress={viewport.scrollToTop}
        />
      </If>
    </View>
  );
}

function launchTranslation(
  text?: string,
  placement?: Point | 'center',
  preserveLayout = false,
  target?: LanguageCode,
) {
  if (text !== undefined) requestedOcr()?.();
  const existing = Window.get(translateWindowId);
  const state = existing?.state();
  const usePointer =
    !state?.visible &&
    Settings.current()?.general.translatePosition === 'pointer';
  const position =
    placement === 'center'
      ? null
      : (placement ?? (usePointer ? pointerPosition() : null));
  if (!state?.visible || placement !== undefined) {
    pointerPermissionMissing.set(position === 'denied' && !requestedOcr());
  }
  const point = position === 'denied' ? null : position;
  if (existing && (!state?.visible || (point && placement))) {
    if (point) {
      existing.setBounds({
        origin: atPointer(
          point,
          state?.bounds.size ?? windowDefaultSize,
          displays(),
        ),
      });
    } else existing.center();
  }
  const window =
    existing ??
    Window.open(() => <TranslateWindow openingPosition={point ?? 'center'} />, {
      id: translateWindowId,
      title: 'vadu 翻译',
      frame: 'none',
      transparent: true,
      backdrop: 'none',
      workspaces: 'all',
      defaultSize: windowDefaultSize,
      minSize: windowMinSize,
      sizeToContent: 'height',
      defaultPosition: point
        ? atPointer(point, windowDefaultSize, displays())
        : 'center',
      shadow: true,
    });
  window.focus();
  if (text !== undefined) requestedText.set({ text, preserveLayout, target });
  return window;
}

export function openTranslateWindow() {
  return launchTranslation(shortcutSelectionText());
}

// 快捷键唤起时取走当前选区，避免隐藏后再次唤起覆盖新草稿。
function shortcutSelectionText() {
  const settings = Settings.current()?.general ?? defaultGeneral;
  if (!settings.selectionShortcutPrefill) return;
  const selection = Selection.current();
  if (!selection?.text.trim()) return;
  Selection.take(selection.id);
  return selection.text;
}

export function translateText(
  text: string,
  preserveLayout = false,
  target?: LanguageCode,
) {
  if (text.trim()) launchTranslation(text, undefined, preserveLayout, target);
}

// 截图到手后立即开窗；只给仍在等待这次识别的窗口交付结果。
export function beginOcrTranslation(signal: AbortSignal, cancel: () => void) {
  const cancelRequest = () => cancel();
  function finish(result?: TranslationSubmission) {
    signal.removeEventListener('abort', finishOnAbort);
    if (requestedOcr() !== cancelRequest) return;
    batch(() => {
      requestedOcr.set(null);
      if (result && !signal.aborted) requestedText.set(result);
    });
  }
  const finishOnAbort = () => finish();
  requestedOcr.set(cancelRequest);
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
  const position =
    Settings.current()?.general.translatePosition ??
    defaultGeneral.translatePosition;
  launchTranslation(text, position === 'pointer' ? anchor : 'center');
}
