import { Scroll, Text, View } from 'nsh';

import { Button } from '@/components/ui/button';
import { colors } from '@/lib/ui/theme';

import { KubaiIcon, type KubaiIconProps } from '../../components/KubaiIcon';
import { Logo } from '../../components/Logo';
import { ocrModels } from '../../feature/ocr/models';
import { SidebarTask } from './SidebarTask';

/** 展开时的宽度；折叠时只留图标一列。 */
export const SETTINGS_SIDEBAR_BREAKPOINT = 768;
const SETTINGS_SIDEBAR_WIDTH = 216;
const SETTINGS_SIDEBAR_COLLAPSED_WIDTH = 72;
const SETTINGS_SIDEBAR_ROW_HEIGHT = 40;

export type SettingsSidebarPage = {
  readonly id: string;
  readonly label: string;
  readonly icon: Pick<KubaiIconProps, 'name' | 'primary' | 'secondary'>;
};

/**
 * 设置页的侧栏：品牌、分类与折叠按钮。上游 0.13 移除 `sidebar`，导航改由应用自己拼装，
 * 这样升级组件库时不必再维护一份分叉的侧栏实现。
 */
export function SettingsSidebar(props: {
  pages: readonly SettingsSidebarPage[];
  expanded: () => boolean;
  activeId: () => string;
  onSelect: (id: string) => void;
  onToggle: () => void;
}) {
  const expanded = () => props.expanded();
  const width = () =>
    expanded() ? SETTINGS_SIDEBAR_WIDTH : SETTINGS_SIDEBAR_COLLAPSED_WIDTH;
  return (
    <View
      testID="settings-sidebar"
      desktop={{ windowDrag: true }}
      style={{ width: width(), flexShrink: 0 }}
    >
      <Scroll
        testID="settings-sidebar-scroll"
        class="min-h-0 flex-1"
        // 首次折叠时才设置 contentStyle 会让 NSH 移动滚动区子视图，导致分类行被裁切。
        contentStyle={{ width: width() }}
      >
        <Logo expanded={expanded} />
        <View
          role="navigation"
          accessibilityLabel="设置分类"
          class="gap-1"
          style={{
            paddingHorizontal: expanded() ? 12 : 0,
            alignItems: expanded() ? 'stretch' : 'center',
          }}
        >
          {props.pages.map((page) => {
            const active = () => props.activeId() === page.id;
            const interaction = KubaiIcon.interaction();
            return (
              <Button
                {...interaction.events}
                testID={`settings-${page.id}`}
                role="link"
                variant="ghost"
                accessibilityLabel={page.label}
                onPress={() => {
                  if (!active()) props.onSelect(page.id);
                }}
                style={{
                  width: expanded() ? '100%' : SETTINGS_SIDEBAR_ROW_HEIGHT,
                  height: SETTINGS_SIDEBAR_ROW_HEIGHT,
                  justifyContent: expanded() ? 'flex-start' : 'center',
                  paddingHorizontal: expanded() ? 12 : 0,
                  gap: 10,
                  ...(active() ? { backgroundColor: colors.accent } : {}),
                }}
              >
                <KubaiIcon
                  {...page.icon}
                  size={20}
                  interaction={interaction}
                  background={active() ? colors.accent : colors.background}
                />
                {expanded() && (
                  <Text class="text-sm text-foreground">{page.label}</Text>
                )}
              </Button>
            );
          })}
        </View>
      </Scroll>
      <View
        class="flex-row items-center gap-2 p-3"
        style={{ justifyContent: expanded() ? 'flex-end' : 'center' }}
      >
        <If when={expanded()}>
          <SidebarTask
            label="OCR 模型"
            progress={ocrModels.progress}
            failed={() =>
              ocrModels.phase() === 'partial' || ocrModels.phase() === 'failed'
            }
            retry={ocrModels.start}
          />
        </If>
        <KubaiIcon.Button
          accessibilityLabel={expanded() ? '折叠侧栏' : '展开侧栏'}
          name="sidebar"
          size="lg"
          onPress={props.onToggle}
        />
      </View>
    </View>
  );
}
