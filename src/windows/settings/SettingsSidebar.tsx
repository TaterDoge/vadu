import { PanelLeft } from 'lucide';
import { Scroll, Text, View } from 'nsh';

import { Button, IconButton } from '@/components/ui/button';
import { Icon, type IconNode } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import { Logo } from '../../components/Logo';

/** 展开时的宽度；折叠时只留图标一列。 */
export const SETTINGS_SIDEBAR_BREAKPOINT = 768;
const SETTINGS_SIDEBAR_WIDTH = 216;
const SETTINGS_SIDEBAR_COLLAPSED_WIDTH = 64;
const SETTINGS_SIDEBAR_ROW_HEIGHT = 40;

export type SettingsSidebarPage = {
  readonly id: string;
  readonly label: string;
  readonly icon: IconNode;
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
  return (
    <View
      testID="settings-sidebar"
      desktop={{ windowDrag: true }}
      style={{
        width: expanded()
          ? SETTINGS_SIDEBAR_WIDTH
          : SETTINGS_SIDEBAR_COLLAPSED_WIDTH,
        flexShrink: 0,
      }}
    >
      <Scroll testID="settings-sidebar-scroll" class="min-h-0 flex-1">
        <Logo expanded={expanded} />
        <View
          role="navigation"
          accessibilityLabel="设置分类"
          class="gap-1 px-3"
        >
          {props.pages.map((page) => {
            const active = () => props.activeId() === page.id;
            return (
              <Button
                testID={`settings-${page.id}`}
                role="link"
                variant="ghost"
                accessibilityLabel={page.label}
                onPress={() => {
                  if (!active()) props.onSelect(page.id);
                }}
                style={{
                  width: '100%',
                  height: SETTINGS_SIDEBAR_ROW_HEIGHT,
                  justifyContent: expanded() ? 'flex-start' : 'center',
                  paddingHorizontal: expanded() ? 12 : 0,
                  gap: 10,
                  ...(active() ? { backgroundColor: colors.accent } : {}),
                }}
              >
                {expanded() ? (
                  <>
                    <Icon icon={page.icon} size={20} tint={colors.foreground} />
                    <Text class="text-sm text-foreground">{page.label}</Text>
                  </>
                ) : (
                  <Icon icon={page.icon} size={20} tint={colors.foreground} />
                )}
              </Button>
            );
          })}
        </View>
      </Scroll>
      <View
        class="p-3"
        style={{ alignItems: expanded() ? 'flex-start' : 'center' }}
      >
        <IconButton
          accessibilityLabel={expanded() ? '折叠侧栏' : '展开侧栏'}
          icon={PanelLeft}
          size="sm"
          onPress={props.onToggle}
        />
      </View>
    </View>
  );
}
