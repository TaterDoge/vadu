import {
  batch,
  cleanup,
  computed,
  effect,
  type InputRef,
  Scroll,
  signal,
  Text,
  untracked,
  View,
} from 'nsh';
import { currentWindow, Window } from 'nsh/desktop';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Select, SelectContent, SelectTrigger } from '@/components/ui/select';

import {
  providerConnectionsSupported,
  Settings,
  SettingsError,
} from '../../feature/settings';
import '../../feature/settings/appearance/theme';
import { translationLanguages } from '../../translation-languages';
import { TranslateInput } from './components/TranslateInput';
import { TranslateResult } from './components/TranslateResult';
import { pinned, TranslateTopBar } from './components/TranslateTopBar';
import { useTranslationSpeech } from './hooks/use-translation-speech';
import {
  createTranslationSession,
  type TranslationSession,
} from './translation-session';

const translateWindowId = 'translate';
const windowMinSize = { width: 480, height: 320 };
const requestedText = signal<string | null>(null);

export function TranslateWindow() {
  let inputRef: InputRef | undefined;
  const window = currentWindow();
  const source = signal('');
  const target = signal(translationLanguages[0].value);
  const sessions = signal<TranslationSession[]>([]);
  const settingsLoaded = signal(false);
  const configError = signal('');
  const available = computed(() =>
    sessions().filter((session) => !session.unavailable()),
  );
  const pending = computed(() =>
    sessions().some((session) => session.pending()),
  );
  const speech = useTranslationSpeech();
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

  function cancel() {
    batch(() => {
      for (const session of sessions()) session.cancel();
    });
  }

  function stopActivity() {
    submission.set(null);
    cancel();
    speech.stop();
  }

  function translate(text: string) {
    const ready = available();
    if (configError() || !ready.length) return;
    speech.stop();
    const language = target();
    batch(() => {
      for (const session of ready) session.submit(language, text);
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
      source.set(text);
      translate(text);
    });
  });

  window.on('close', stopActivity);
  cleanup(() => {
    mounted = false;
    submission.set(null);
    cancel();
    pinned.set(false);
  });

  window.on('focusChange', ({ focused }) => {
    if (focused) {
      inputRef?.focus();
    } else if (!pinned()) {
      window.hide();
    }
  });

  return (
    <View
      testID="translation-workspace"
      role="region"
      accessibilityLabel="翻译工作台"
      class="min-w-0 flex-1 overflow-hidden rounded-xl bg-background text-foreground"
      // 按当前窗口宽度测量内容，让译文在结果区内换行。
      style={{
        minHeight: windowMinSize.height,
        maxWidth:
          window.state()?.contentBounds.size.width || windowMinSize.width,
      }}
    >
      <TranslateTopBar />
      <View class="min-h-0 flex-1 gap-2 px-2 pb-4">
        <TranslateInput
          inputRef={(node) => {
            inputRef = node;
          }}
          value={source()}
          readonly={pending()}
          onChange={source.set}
          onSubmit={(text) => {
            if (!pending() && text.trim()) submission.set(text);
          }}
        />
        <View class="shrink-0 flex-row items-center justify-between gap-2">
          <Select
            value={target()}
            onChange={({ value }) => {
              if (value !== null) target.set(value);
            }}
            disabled={pending()}
          >
            <SelectTrigger
              testID="translation-language"
              accessibilityLabel="目标语言"
              style={{ width: 120, minWidth: 0, flexShrink: 0 }}
            />
            <SelectContent items={translationLanguages} cover={false} />
          </Select>
        </View>
        <Scroll
          testID="translation-results"
          role="region"
          accessibilityLabel="翻译结果"
          // 用内容高度参与窗口测量，超出上限后在结果区滚动。
          style={{ flexGrow: 1, flexShrink: 1, maxHeight: 320 }}
          contentClass="gap-2"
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
        </Scroll>
      </View>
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
    frame: 'none',
    transparent: true,
    backdrop: 'none',
    workspaces: 'all',
    defaultSize: windowMinSize,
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
