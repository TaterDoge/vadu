import {
  type Bounds,
  computed,
  effect,
  type JSX,
  linkedSignal,
  Scroll,
  signal,
  untracked,
  View,
  type ViewStyle,
} from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { Card } from '@/components/ui/card';
import { createNavStack, NavPage, NavStack } from '@/components/ui/nav-stack';
import { WindowResizeEdges } from '@/components/ui/title-bar';
import { Toaster } from '@/components/ui/toast';
import { rounded, shape } from '@/lib/ui/theme';

import { checkOnSettingsFocus } from '../../app/updater';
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
  type SettingsSidebarPage,
} from './SettingsSidebar';

type SettingsPage = SettingsSidebarPage & {
  render: (
    onPreviewOnboarding: () => void,
    toastStyle: () => ViewStyle,
  ) => JSX.Element;
  scroll: boolean;
};

const settingsPages = [
  {
    id: 'general',
    label: '通用',
    icon: { name: 'settings' },
    render: () => <GeneralPage />,
    scroll: true,
  },
  {
    id: 'providers',
    label: '服务商',
    icon: { name: 'server' },
    render: () => <ProvidersPage />,
    scroll: false,
  },
  {
    id: 'prompts',
    label: '提示词',
    icon: { name: 'file-text' },
    render: () => <PromptsPage />,
    scroll: true,
  },
  {
    id: 'shortcuts',
    label: '快捷键',
    icon: { name: 'keyboard' },
    render: () => <ShortcutsPage />,
    scroll: true,
  },
  {
    id: 'appearance',
    label: '外观',
    icon: { name: 'appearance' },
    render: () => <AppearancePage />,
    scroll: true,
  },
  {
    id: 'permissions',
    label: '权限',
    icon: { name: 'shield' },
    render: (onPreviewOnboarding: () => void) => (
      <PermissionsPage onPreviewOnboarding={onPreviewOnboarding} />
    ),
    scroll: true,
  },
  {
    id: 'backup',
    label: '备份恢复',
    icon: { name: 'history' },
    render: (_, toastStyle) => <BackupPage toastStyle={toastStyle} />,
    scroll: true,
  },
  {
    id: 'about',
    label: '关于',
    icon: { name: 'info' },
    render: () => <AboutPage />,
    scroll: true,
  },
] as const satisfies readonly SettingsPage[];

type SettingsRoute = (typeof settingsPages)[number];

export function SettingsWindow() {
  const nav = createNavStack<SettingsRoute>([settingsPages[0]]);
  const activePage = () => nav.routes().at(-1);
  const window = currentWindow();
  const focused = computed(() => {
    const state = window.state();
    return !!state?.visible && !state.minimized && !!state.focused;
  });
  effect(() => {
    if (focused()) untracked(() => void checkOnSettingsFocus());
  });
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
  // 通知浮层相对窗口定位，按内容卡片的范围居中。引导页占满整个窗口。
  const bounds = signal<Bounds | null>(null);
  const toastStyle = computed<ViewStyle>(() => {
    const content = showOnboarding() ? null : bounds();
    const gutter = content?.origin.y ?? 0;
    return {
      marginLeft: content?.origin.x ?? 0,
      marginRight: gutter,
      // 设置窗口没有系统按钮，抵消标题栏预留，并把默认的 16 点上间距减至 8 点。
      marginTop: gutter - window.titleBar().height - 8,
      maxWidth: content?.size.width
        ? Math.max(0, content.size.width - 32)
        : '100%',
    };
  });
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
                        toastStyle={toastStyle}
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
      <Toaster side="start" align="center" style={toastStyle()} />
      <WindowResizeEdges />
    </View>
  );
}

function SettingsPageContent(props: {
  page: SettingsRoute;
  toastStyle: () => ViewStyle;
  onPreviewOnboarding: () => void;
}) {
  return props.page.scroll ? (
    <Scroll class="min-h-0 flex-1">
      <View class="p-6">
        {props.page.render(props.onPreviewOnboarding, props.toastStyle)}
      </View>
    </Scroll>
  ) : (
    props.page.render()
  );
}
