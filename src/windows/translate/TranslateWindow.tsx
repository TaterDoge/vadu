import { ArrowRight, ArrowUpToLine } from 'lucide';
import {
  batch,
  cleanup,
  computed,
  effect,
  type InputRef,
  Scroll,
  type ScrollRef,
  signal,
  Text,
  untracked,
  View,
  type ViewRef,
} from 'nsh';
import { currentWindow, Window } from 'nsh/desktop';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { RoundButton } from '@/components/ui/button';
import { Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import {
  providerConnectionsSupported,
  Settings,
  SettingsError,
} from '../../feature/settings';
import '../../feature/settings/appearance/theme';
import { detectLanguage } from '../../language-detection';
import {
  getLanguage,
  isLanguage,
  type LanguageCode,
  languages,
} from '../../languages';
import { LanguagePicker } from './components/LanguagePicker';
import { TranslateInput } from './components/TranslateInput';
import { TranslateResult } from './components/TranslateResult';
import {
  pinned,
  toolbarHeight,
  TranslateTopBar,
} from './components/TranslateTopBar';
import { useTranslationSpeech } from './hooks/use-translation-speech';
import {
  createTranslationSession,
  type TranslationSession,
} from './translation-session';

const translateWindowId = 'translate';
const windowMinSize = { width: 480, height: 0 };
const windowDefaultSize = { width: 480, height: 320 };
const requestedText = signal<string | null>(null);
const sourceSpeechId = Symbol('source-speech');

type LanguageSide = 'source' | 'target';

export function TranslateWindow() {
  let inputRef: InputRef | undefined;
  let workspaceRef: ViewRef | undefined;
  const window = currentWindow();
  const source = signal('');
  const target = signal<LanguageCode>(languages[0].value);
  const sourceLanguage = signal<LanguageCode | 'auto'>('auto');
  const languagePicker = signal<LanguageSide | null>(null);
  // undefined 表示尚未识别，null 表示已识别但没有可用语种。
  const detectedLanguage = signal<LanguageCode | null | undefined>(undefined);
  let detectionTimer: ReturnType<typeof setTimeout> | undefined;
  const speechLanguage = () => {
    const selected = sourceLanguage();
    return selected === 'auto' ? (detectedLanguage() ?? undefined) : selected;
  };
  const sourceLanguageItems = computed(() => {
    const detected = detectedLanguage();
    return [
      {
        value: 'auto',
        title: detected ? `自动（${getLanguage(detected).title}）` : '自动检测',
      },
      ...languages,
    ];
  });
  const sessions = signal<TranslationSession[]>([]);
  const settingsLoaded = signal(false);
  const configError = signal('');
  const available = computed(() =>
    sessions().filter((session) => !session.unavailable()),
  );
  const pending = computed(() =>
    sessions().some((session) => session.pending()),
  );
  const hasResults = computed(() =>
    sessions().some(
      (session) =>
        Boolean(session.result()) ||
        Boolean(session.error()) ||
        session.cancelled(),
    ),
  );
  const speech = useTranslationSpeech();
  let scrollRef: ScrollRef | undefined;
  let resultsRef: ViewRef | undefined;
  const atBottom = signal(true);
  const showBackToTop = signal(false);
  let returningToTop = false;
  const submission =
    window.id === translateWindowId
      ? requestedText
      : signal<string | null>(null);
  let mounted = true;
  let wasVisible = false;

  effect(() => {
    const profiles = Settings.current()?.profiles ?? [];
    untracked(() =>
      batch(() => {
        // 用 Profile ID 保留重排前的译文和模型选择，停用时取消卡片请求。
        const previous = new Map(
          sessions().map((session) => [session.profile().id, session]),
        );
        const next = [];
        for (const profile of profiles) {
          if (!profile.enabled) continue;
          const session = previous.get(profile.id);
          if (session) {
            previous.delete(profile.id);
            session.updateProfile(profile);
          }
          next.push(session ?? createTranslationSession(profile));
        }
        for (const [id, session] of previous) {
          session.cancel();
          speech.stop(id);
        }
        sessions.set(next);
      }),
    );
  });

  function setLanguagePicker(side: LanguageSide, open: boolean) {
    if (open) languagePicker.set(side);
    else if (languagePicker() === side) languagePicker.set(null);
  }

  function cancel() {
    batch(() => {
      for (const session of sessions()) session.cancel();
    });
  }

  function stopActivity() {
    returningToTop = false;
    languagePicker.set(null);
    submission.set(null);
    cancel();
    speech.stop();
  }

  function detectSourceLanguage(text: string) {
    clearTimeout(detectionTimer);
    detectionTimer = undefined;
    const cached = detectedLanguage();
    if (cached !== undefined) return cached;
    const detected = detectLanguage(text);
    detectedLanguage.set(detected);
    return detected;
  }

  function scheduleLanguageDetection(text: string) {
    clearTimeout(detectionTimer);
    detectedLanguage.set(undefined);
    detectionTimer =
      sourceLanguage() === 'auto' && text.trim()
        ? setTimeout(() => detectSourceLanguage(text), 200)
        : undefined;
  }

  function updateSource(text: string) {
    if (text === source()) return;
    speech.stop(sourceSpeechId);
    batch(() => {
      source.set(text);
      scheduleLanguageDetection(text);
    });
  }

  function clearResults() {
    submission.set(null);
    speech.stop();
    for (const session of sessions()) session.clear();
  }

  function translate(text: string) {
    const ready = available();
    if (configError() || !ready.length) return;
    languagePicker.set(null);
    speech.stop();
    const selectedSource = sourceLanguage();
    const from =
      selectedSource === 'auto'
        ? (detectSourceLanguage(text) ?? 'auto')
        : selectedSource;
    const language = target();
    returningToTop = false;
    batch(() => {
      atBottom.set(true);
      for (const session of ready) session.submit(from, language, text);
    });
  }

  void Settings.read()
    .catch((cause) => {
      if (mounted) {
        configError.set(
          cause instanceof SettingsError
            ? cause.message
            : '无法读取翻译服务商配置。',
        );
      }
    })
    .then(() => {
      if (mounted) settingsLoaded.set(true);
    });

  // 等浮窗显示且配置加载后再提交，隐藏时丢弃未处理的提交。
  effect(() => {
    const visible = window.state()?.visible === true;
    if (!visible && wasVisible) untracked(stopActivity);
    wasVisible = visible;
    if (!visible || !settingsLoaded()) return;

    const text = submission();
    if (text === null) return;
    untracked(() => {
      submission.set(null);
      updateSource(text);
      translate(text);
    });
  });

  window.on('close', stopActivity);
  cleanup(() => {
    mounted = false;
    clearTimeout(detectionTimer);
    submission.set(null);
    cancel();
    pinned.set(false);
  });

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
      Math.abs(extraHeight) > 1 ? bounds.size.height - extraHeight : undefined;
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
  });

  // 仅在贴底阅读时订阅译文增量，并在当轮布局完成后显示末尾。
  effect(() => {
    if (!pending() || !atBottom()) return;
    for (const session of sessions()) session.result();
    untracked(() => resultsRef?.reveal({ vertical: 'end', animated: false }));
  });

  window.on('focusChange', ({ focused }) => {
    if (focused) {
      inputRef?.focus();
      return;
    }
    returningToTop = false;
    languagePicker.set(null);
    if (!pinned()) window.hide();
  });

  return (
    <View
      ref={(node) => {
        workspaceRef = node;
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
        ref={(node) => {
          scrollRef = node;
        }}
        onWheel={() => {
          returningToTop = false;
        }}
        onScrollDragStart={() => {
          returningToTop = false;
        }}
        onScroll={({ offset, contentSize, size }) => {
          const atTop = offset.y <= 1;
          if (returningToTop && atTop) {
            returningToTop = false;
            // 提前聚焦会把输入框立即滚入视口，打断动画。
            inputRef?.focus();
          }
          atBottom.set(
            !returningToTop && offset.y + size.height >= contentSize.height - 1,
          );
          showBackToTop.set(!atTop && contentSize.height > size.height + 1);
        }}
        // 上限取所在屏幕可用高度，屏幕未知时不限制，交给窗口测量。
        style={{
          flexGrow: 1,
          flexShrink: 1,
          maxHeight: window.state()?.display
            ? window.state()!.display!.visibleBounds.size.height - toolbarHeight
            : undefined,
        }}
        contentClass="gap-2 px-2"
      >
        <TranslateInput
          inputRef={(node) => {
            inputRef = node;
          }}
          value={source()}
          readonly={pending()}
          hasResults={hasResults()}
          speech={speech.controls(sourceSpeechId, source(), speechLanguage())}
          onChange={updateSource}
          onClear={clearResults}
          onSubmit={(text) => {
            if (!pending() && text.trim()) submission.set(text);
          }}
        />
        <View class="shrink-0 flex-row items-center gap-2">
          <LanguagePicker
            open={languagePicker() === 'source'}
            onOpenChange={(open) => setLanguagePicker('source', open)}
            items={sourceLanguageItems()}
            value={sourceLanguage()}
            onChange={(value) => {
              if (value === sourceLanguage()) return;
              if (value !== 'auto' && !isLanguage(value)) return;
              speech.stop(sourceSpeechId);
              batch(() => {
                sourceLanguage.set(value);
                scheduleLanguageDetection(source());
              });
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
              if (isLanguage(value)) target.set(value);
            }}
            disabled={pending()}
            testID="translation-language"
            accessibilityLabel="目标语言"
          />
        </View>
        <View
          class="gap-2 pb-4"
          ref={(node) => {
            resultsRef = node;
          }}
        >
          <If when={configError()}>
            <Alert variant="destructive" style={{ padding: 4 }}>
              <AlertDescription>{configError()}</AlertDescription>
            </Alert>
          </If>
          <If when={!sessions().length && !configError()}>
            <Text class="px-2 pt-2 text-sm text-muted-foreground">
              {providerConnectionsSupported
                ? '请在设置中启用服务商并保存模型。'
                : '当前平台不支持服务商连接。'}
            </Text>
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
      <If when={showBackToTop()}>
        <RoundButton
          variant="secondary"
          size="lg"
          icon={ArrowUpToLine}
          accessibilityLabel="回到顶部"
          style={{ position: 'absolute', right: 16, bottom: 8, zIndex: 1 }}
          onPress={() => {
            if (!scrollRef) return;
            returningToTop = true;
            atBottom.set(false);
            scrollRef.scrollTo({ y: 0, animated: true });
          }}
        />
      </If>
    </View>
  );
}

export function openTranslateWindow() {
  const currentWindow = Window.get(translateWindowId);
  if (currentWindow) {
    currentWindow.focus();
    return;
  }
  const window = Window.open(TranslateWindow, {
    id: translateWindowId,
    title: 'vadu 翻译',
    frame: 'none',
    transparent: true,
    backdrop: 'none',
    workspaces: 'all',
    defaultSize: windowDefaultSize,
    minSize: windowMinSize,
    sizeToContent: 'height',
    defaultPosition: 'center',
    shadow: true,
  });
  window.focus();
  return window;
}

export function translateText(text: string) {
  if (!text.trim()) return;
  openTranslateWindow();
  requestedText.set(text);
}
