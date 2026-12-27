import { type Point, Scroll, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { scrollbarTheme } from '@/components/ui/scrollbar';
import { titleBarInset } from '@/lib/ui/surface-look';

import { KubaiIcon } from '../../components/KubaiIcon';

import '../../feature/settings/appearance/theme';
import { openSettings } from '../settings/open';
import { TranslateInput } from './components/TranslateInput';
import { TranslateResult } from './components/TranslateResult';
import { TranslateTopBar } from './components/TranslateTopBar';
import { useTranslateWindowLayout } from './hooks/use-translate-window-layout';
import { type TranslateWindowStore } from './translate-window-store';
import {
  createTranslationWorkspace,
  TranslationWorkspaceContext,
} from './translation-workspace';

export function TranslateWindow(props: {
  openingPosition?: Point | 'center';
  store: TranslateWindowStore;
}) {
  const workspace = createTranslationWorkspace(props.store);
  const { viewport, configError, settingsLoaded, translation, recognizing } =
    workspace;
  const { CopyToaster } = workspace;
  const { sessions } = translation;
  const layout = useTranslateWindowLayout(
    props.openingPosition,
    settingsLoaded,
    props.openingPosition !== undefined,
  );
  return (
    <TranslationWorkspaceContext.Provider value={workspace}>
      <View
        ref={layout.setWorkspaceRef}
        onLayout={({ bounds }) =>
          layout.measureOpeningHeight(bounds.size.height)
        }
        testID="translation-workspace"
        focusable={false}
        role="region"
        accessibilityLabel="翻译工作台"
        class="min-w-0 flex-1 overflow-hidden rounded-xl bg-background text-foreground"
        // 按当前窗口宽度测量内容，让译文在结果区内换行。
        style={{ maxWidth: layout.maxWidth() }}
      >
        <TranslateTopBar />
        <Scroll
          testID="translation-results"
          role="region"
          accessibilityLabel="翻译结果"
          ref={viewport.setScrollRef}
          scrollbar={{
            ...scrollbarTheme,
            mode: 'scrolling',
            motion: {
              ...scrollbarTheme.motion,
              idle: 800,
              enter: 150,
              exit: 250,
            },
          }}
          onWheel={viewport.stopReturnToTop}
          onScrollDragStart={viewport.stopReturnToTop}
          onScroll={viewport.onScroll}
          // 上限取所在屏幕可用高度，屏幕未知时不限制，交给窗口测量。
          style={{
            flexGrow: 1,
            flexShrink: 1,
            maxHeight: layout.screenContentHeight(),
          }}
          contentClass="gap-2 px-2 pb-2"
        >
          <If when={props.store.pointerPermissionMissing() && !recognizing()}>
            <Alert
              testID="translation-pointer-permission"
              style={{ padding: 8 }}
            >
              <AlertDescription>
                未授予辅助功能权限，已居中打开。可在设置 → 权限中授权。
              </AlertDescription>
            </Alert>
          </If>
          <TranslateInput />
          <View class="gap-2" ref={viewport.setResultsRef}>
            <If when={configError()}>
              <Alert variant="destructive" style={{ padding: 4 }}>
                <AlertDescription>{configError()}</AlertDescription>
              </Alert>
            </If>
            <If when={settingsLoaded() && !configError() && !sessions().length}>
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
                    <KubaiIcon name="server" size={24} />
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
            <Each of={sessions()} key={(session) => session.profile().id}>
              {(session) => <TranslateResult session={session()} />}
            </Each>
          </View>
        </Scroll>
        <If when={viewport.showBackToTop()}>
          <KubaiIcon.Button
            name="circle-arrow-up"
            iconSize={26}
            accessibilityLabel="回到顶部"
            style={{
              position: 'absolute',
              right: 16,
              bottom: 48,
              zIndex: 1,
              borderRadius: 999,
            }}
            onPress={viewport.scrollToTop}
          />
        </If>
        {/* 浮窗顶部中央没有系统按钮，抵消标题栏预留并将默认间距从 16 点减到 8 点。 */}
        <CopyToaster
          style={{ width: 132, marginTop: -titleBarInset('top') - 8 }}
        />
      </View>
    </TranslationWorkspaceContext.Provider>
  );
}
