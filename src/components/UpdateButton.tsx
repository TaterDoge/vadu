import { colors } from '@/lib/ui/theme';

import { updater } from '../feature/updater';
import { aboutRequested, openSettings } from '../windows/settings/open';
import { KubaiIcon } from './KubaiIcon';

export function UpdateButton(props: { testID: string }) {
  return (
    <If when={!!updater.update()}>
      <KubaiIcon.Button
        testID={props.testID}
        name="circle-arrow-up"
        class="motion-safe:animate-bounce"
        primary={colors.success}
        size="sm"
        accessibilityLabel="查看更新"
        onPress={() => {
          aboutRequested.set(true);
          openSettings();
        }}
      />
    </If>
  );
}
