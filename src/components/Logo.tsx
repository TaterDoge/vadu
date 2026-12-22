import { appInfo, Image, Text, View } from 'nsh';

import appIcon from '@/assets/icon.png';

import { updater } from '../feature/updater';

function Version(props: { updateAvailable: boolean }) {
  const { version } = appInfo();
  return (
    <If when={version}>
      <View class="flex-row items-center gap-2">
        <Text class="text-xs text-muted-foreground">{`v${version}`}</Text>
        <If when={props.updateAvailable}>
          <Text class="rounded-full bg-primary px-2 text-xs text-primary-foreground">
            有新版本
          </Text>
        </If>
      </View>
    </If>
  );
}

export function Logo(props: { expanded: () => boolean }) {
  return (
    <View
      class="flex-row items-center gap-2 pt-5 pb-5"
      style={{
        justifyContent: props.expanded() ? 'flex-start' : 'center',
        paddingHorizontal: props.expanded() ? 16 : 0,
      }}
    >
      <Image
        testID="settings-logo"
        src={appIcon}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: 44, height: 44 }}
      />
      <If when={props.expanded()}>
        <View>
          <Text class="text-xl font-semibold text-foreground">vadu</Text>
          <Version updateAvailable={!!updater.update()} />
        </View>
      </If>
    </View>
  );
}
