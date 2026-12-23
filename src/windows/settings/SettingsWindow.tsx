import {
  FileText,
  History,
  Info,
  Keyboard,
  Palette,
  Server,
  Settings as SettingsIcon,
  Shield,
} from 'lucide';
import {
  type Bounds,
  computed,
  effect,
  linkedSignal,
  Scroll,
  signal,
  Storage,
  untracked,
  View,
} from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { Card } from '@/components/ui/card';
import { createNavStack, NavPage, NavStack } from '@/components/ui/nav-stack';
import { WindowResizeEdges } from '@/components/ui/title-bar';
import { toast, Toaster } from '@/components/ui/toast';
import { rounded, shape } from '@/lib/ui/theme';

import { checkOnSettingsFocus } from '../../app/updater';
import { toastPositions } from '../../feature/settings/appearance/config';
import { themePreferences } from '../../feature/settings/appearance/theme';
import { updater } from '../../feature/updater';
import { onboardingPending } from './first-launch';
import { Onboarding } from './Onboarding';
import { aboutRequested } from './open';
import { AboutPage } from './pages/about/AboutPage';
import { AppearancePage } from './pages/appearance/AppearancePage';
import { BackupPage } from './pages/backup/BackupPage';
import { GeneralPage } from './pages/general/GeneralPage';
import { PermissionsPage } from './pages/permissions/PermissionsPage';
import { PromptsPage } from './pages/prompts/PromptsPage';
import { ProvidersPage } from './pages/providers/ProvidersPage';
import { ShortcutsPage } from './pages/shortcuts/ShortcutsPage';
import {
  SETTINGS_SIDEBAR_BREAKPOINT,
  SettingsSidebar,
} from './SettingsSidebar';

const settingsPages = [
  {
    id: 'general',
    label: '通用',
    icon: SettingsIcon,
    render: () => <GeneralPage />,
    scroll: true,
  },
  {
    id: 'providers',
    label: '服务商',
    icon: Server,
    render: () => <ProvidersPage />,
    scroll: false,
  },
  {
    id: 'prompts',
    label: '提示词',
    icon: FileText,
    render: () => <PromptsPage />,
    scroll: true,
  },
  {
    id: 'shortcuts',
    label: '快捷键',
    icon: Keyboard,
    render: () => <ShortcutsPage />,
    scroll: true,
  },
  {
    id: 'appearance',
    label: '外观',
    icon: Palette,
    render: () => <AppearancePage />,
    scroll: true,
  },
  {
    id: 'permissions',
    label: '权限',
    icon: Shield,
    render: (onPreviewOnboarding: () => void) => (
      <PermissionsPage onPreviewOnboarding={onPreviewOnboarding} />
    ),
    scroll: true,
  },
  {
    id: 'backup',
    label: '备份恢复',
    icon: History,
    render: () => <BackupPage />,
    scroll: true,
  },
  {
    id: 'about',
    label: '关于',
    icon: Info,
    render: () => <AboutPage />,
    scroll: true,
  },
] as const;

type SettingsRoute = (typeof settingsPages)[number];

function setupUpdateNotice() {
  const window = currentWindow();
  const visible = computed(() => {
    const state = window.state();
    return !!state?.visible && !state.minimized;
  });
  const focused = computed(() => visible() && !!window.state()?.focused);
  effect(() => {
    if (focused()) untracked(() => void checkOnSettingsFocus());
  });
  const key = 'vadu.updater.notifiedVersion';
  const notified = signal<string | null>(null);
  void Storage.getItem(key)
    .then((value) => notified.set(value ?? ''))
    .catch(() => notified.set(''));
  effect(() => {
    if (!visible() || updater.phase() !== 'ready') return;
    const version = updater.update()?.version;
    if (!version || notified() === null || notified() === version) return;
    untracked(() => {
      notified.set(version);
      toast.success(`Vadu ${version} 已下载，可在「关于」中重启更新`, {
        id: 'update-ready',
        testID: 'update-ready',
        duration: 5000,
      });
      void Storage.setItem(key, version).catch(() => {});
    });
  });
}

export function SettingsWindow() {
  setupUpdateNotice();
  const nav = createNavStack<SettingsRoute>([settingsPages[0]]);
  const activePage = () => nav.routes().at(-1);
  const window = currentWindow();
  // 只在当前窗口跨过断点时重置手动选择，隐藏期间的零宽度沿用上一次布局。
  const wide = computed<boolean>((previous) => {
    const width = window.state()?.contentBounds.size.width ?? 0;
    return width > 0
      ? width >= SETTINGS_SIDEBAR_BREAKPOINT
      : (previous ?? true);
  });
  const sidebarOpen = linkedSignal(wide);
  const previewing = signal(false);
  const dismissed = signal(false);

  const showOnboarding = () =>
    previewing() || (!dismissed() && onboardingPending());
  effect(() => {
    if (!aboutRequested() || showOnboarding()) return;
    untracked(() => {
      aboutRequested.set(false);
      if (activePage()?.id !== 'about')
        nav.replace(settingsPages.find((page) => page.id === 'about')!);
    });
  });
  const position = computed(() =>
    toastPositions.find(
      (item) => item.value === themePreferences().toastPosition,
    )!,
  );
  // Overlay 固定在窗口上，额外留出侧栏和内容卡片外边距。
  const bounds = signal<Bounds | null>(null);
  const contentWidth = () => bounds()?.size.width ?? 0;
  const left = () => (showOnboarding() ? 0 : (bounds()?.origin.x ?? 0));
  const gutter = () => (showOnboarding() ? 0 : (bounds()?.origin.y ?? 0));
  const exitOnboarding = () => {
    dismissed.set(true);
    previewing.set(false);
  };

  return (
    <View
      testID="settings-center"
      role="region"
      accessibilityLabel="设置中心"
      class="min-h-0 flex-1 flex-row overflow-hidden bg-background"
      style={[
        rounded(shape.container),
        {
          paddingTop: 'env(safe-area-inset-top)',
          paddingRight: 'env(safe-area-inset-right)',
          paddingBottom: 'env(safe-area-inset-bottom)',
          paddingLeft: 'env(safe-area-inset-left)',
        },
      ]}
    >
      <If
        when={showOnboarding()}
        else={
          <View class="min-h-0 flex-1 flex-row overflow-hidden">
            <SettingsSidebar
              pages={settingsPages}
              expanded={() => sidebarOpen()}
              activeId={() => activePage()?.id ?? settingsPages[0].id}
              onSelect={(id) => {
                const page = settingsPages.find(
                  (candidate) => candidate.id === id,
                );
                if (page) nav.replace(page);
              }}
              onToggle={() => sidebarOpen.set(!sidebarOpen())}
            />
            <View
              onLayout={(event) => bounds.set(event.bounds)}
              class="my-4 mr-4 min-w-0 flex-1 overflow-hidden"
              style={rounded(shape.container)}
            >
              <NavStack
                state={nav}
                testID="settings-router"
                class="min-w-0 flex-1"
              >
                {(page) => (
                  <NavPage headerVisible={false} animation="default">
                    <Card
                      testID="settings-content"
                      role="region"
                      accessibilityLabel={page.label}
                      class="min-h-0 flex-1"
                      style={{ paddingVertical: 0 }}
                    >
                      <SettingsPageContent
                        page={page}
                        onPreviewOnboarding={() => previewing.set(true)}
                      />
                    </Card>
                  </NavPage>
                )}
              </NavStack>
            </View>
          </View>
        }
      >
        <Onboarding preview={previewing()} onExit={exitOnboarding} />
      </If>
      <Toaster
        side={position().side}
        align={position().align}
        style={{
          marginLeft: left(),
          marginRight: gutter(),
          marginVertical: gutter(),
          maxWidth:
            showOnboarding() || !contentWidth()
              ? '100%'
              : Math.max(0, contentWidth() - 32),
        }}
      />
      <WindowResizeEdges />
    </View>
  );
}

function SettingsPageContent(props: {
  page: SettingsRoute;
  onPreviewOnboarding: () => void;
}) {
  return props.page.scroll ? (
    <Scroll class="min-h-0 flex-1">
      <View class="p-6">{props.page.render(props.onPreviewOnboarding)}</View>
    </Scroll>
  ) : (
    props.page.render()
  );
}
