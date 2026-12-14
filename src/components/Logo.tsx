import { Image, Text, View } from 'nsh';

import appIcon from '@/assets/icon.png';

/** 品牌区：展开时显示名称，折叠时只留居中的图标。 */
export function Logo(props: { expanded: () => boolean }) {
  return (
    <View
      class="flex-row items-center gap-3 pt-10 pb-8"
      style={{
        justifyContent: props.expanded() ? 'flex-start' : 'center',
        paddingHorizontal: props.expanded() ? 20 : 0,
      }}
    >
      <Image
        testID="settings-logo"
        src={appIcon}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: 32, height: 32 }}
      />
      <If when={props.expanded()}>
        <View>
          <Text class="text-base font-semibold text-foreground">vadu</Text>
          <Text class="text-xs text-muted-foreground">管理面板</Text>
        </View>
      </If>
    </View>
  );
}
