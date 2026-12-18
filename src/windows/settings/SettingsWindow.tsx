import {
  FileText,
  History,
  Keyboard,
  Palette,
  Server,
  Settings as SettingsIcon,
  Shield,
} from 'lucide';
import { effect, Scroll, signal, View } from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { Card } from '@/components/ui/card';
import { createNavStack, NavPage, NavStack } from '@/components/ui/nav-stack';
import { WindowResizeEdges } from '@/components/ui/title-bar';
import { Toaster } from '@/components/ui/toast';
import { rounded, shape } from '@/lib/ui/theme';

import { Settings } from '../../feature/settings';
import { Onboarding } from './Onboarding';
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
    id: 'permissions',
    label: '权限',
    icon: Shield,
    render: (onPreviewOnboarding: () => void) => (
      <PermissionsPage onPreviewOnboarding={onPreviewOnboarding} />
    ),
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
    id: 'appearance',
    label: '外观',
    icon: Palette,
    render: () => <AppearancePage />,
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
    id: 'prompts',
    label: '提示词',
    icon: FileText,
    render: () => <PromptsPage />,
    scroll: true,
  },
  {
    id: 'backup',
    label: '备份恢复',
    icon: History,
    render: () => <BackupPage />,
    scroll: true,
  },
] as const;

type SettingsRoute = (typeof settingsPages)[number];

export function SettingsWindow() {
  const nav = createNavStack<SettingsRoute>([settingsPages[0]]);
  const activePage = () => nav.routes().at(-1);
  const window = currentWindow();
  const sidebarOpen = signal(true);
  const previewing = signal(false);
  const dismissed = signal(false);
  let isNarrow = false;
  effect(() => {
    // 多窗口共用的 windowSize 可能来自翻译浮窗。
    const width = window.state()?.contentBounds.size.width ?? 0;
    if (width <= 0) return;
    const nextIsNarrow = width < SETTINGS_SIDEBAR_BREAKPOINT;
    if (nextIsNarrow === isNarrow) return;
    isNarrow = nextIsNarrow;
    sidebarOpen.set(!nextIsNarrow);
  });

  const onboardingPending = () =>
    Settings.current()?.general.onboardingPending ?? false;
  const showOnboarding = () =>
    previewing() || (!dismissed() && onboardingPending());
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
      <Toaster side="start" align="center" />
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
