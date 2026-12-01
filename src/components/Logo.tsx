import { Text, View } from 'nsh';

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
      <View
        class="h-8 w-8 items-center justify-center rounded-xl bg-primary"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text class="text-lg font-bold text-primary-foreground">v</Text>
      </View>
      <If when={props.expanded()}>
        <View>
          <Text class="text-base font-semibold text-foreground">vadu</Text>
          <Text class="text-xs text-muted-foreground">管理面板</Text>
        </View>
      </If>
    </View>
  );
}
