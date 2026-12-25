import { View } from 'nsh';

import { KubaiIcon } from '../../../components/KubaiIcon';
import { updater } from '../../../feature/updater';
import { aboutRequested, openSettings } from '../../settings/open';
import { useTranslationWorkspace } from '../translation-workspace';

export const toolbarHeight = 28;

export function TranslateTopBar() {
  const { pinned, togglePin } = useTranslationWorkspace().window;

  return (
    <View
      testID="translation-toolbar"
      class="shrink-0 flex-row items-center justify-between px-2"
      style={{ height: toolbarHeight }}
      desktop={{ windowDrag: true }}
    >
      <KubaiIcon.Toggle
        name="pin"
        size="sm"
        rotateDeg={pinned() ? -45 : 0}
        accessibilityLabel={pinned() ? '取消固定窗口' : '固定窗口'}
        pressed={pinned()}
        onPressedChange={togglePin}
      />
      <View class="flex-row items-center gap-1">
        <If when={!!updater.update()}>
          <KubaiIcon.Button
            testID="translation-update"
            name="circle-arrow-up"
            size="sm"
            accessibilityLabel="查看更新"
            onPress={() => {
              aboutRequested.set(true);
              openSettings();
            }}
          />
        </If>
        <KubaiIcon.Button
          name="settings"
          size="sm"
          accessibilityLabel="打开设置"
          onPress={openSettings}
        />
      </View>
    </View>
  );
}
