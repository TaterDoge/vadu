import { appInfo, Image, Text, View } from 'nsh';

import wordmark from '@/assets/vadu-wordmark.svg';
import { colors } from '@/lib/ui/theme';

import { KubaiIcon } from './KubaiIcon';
import { UpdateButton } from './UpdateButton';

export function LogoMark(props: { testID: string; size: number }) {
  return (
    <View
      testID={props.testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <KubaiIcon name="vadu" size={props.size} />
    </View>
  );
}

function Version() {
  const { version } = appInfo();
  return (
    <If when={version}>
      <View class="flex-row items-center gap-2">
        <Text class="text-xs text-muted-foreground">{`v${version}`}</Text>
        <View class="h-4 justify-center">
          <UpdateButton testID="settings-update" />
        </View>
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
      <LogoMark testID="settings-logo" size={44} />
      <If when={props.expanded()}>
        <View class="gap-1">
          <Image
            src={wordmark}
            accessibilityLabel="Vadu"
            style={{ width: 47, height: 15, tintColor: colors.foreground }}
          />
          <Version />
        </View>
      </If>
    </View>
  );
}
