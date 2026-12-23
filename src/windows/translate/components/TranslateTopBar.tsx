import { CircleArrowUp, Pin, Settings as SettingsIcon } from 'lucide';
import { View } from 'nsh';

import { IconButton } from '@/components/ui/button';
import { Toggle } from '@/components/ui/toggle';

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
      <Toggle
        size="sm"
        icon={Pin}
        iconFill
        accessibilityLabel={pinned() ? '取消固定窗口' : '固定窗口'}
        pressed={pinned()}
        onPressedChange={togglePin}
      />
      <View class="flex-row items-center gap-1">
        <If when={!!updater.update() && updater.phase() !== 'scheduled'}>
          <IconButton
            testID="translation-update"
            size="sm"
            icon={CircleArrowUp}
            class="tint-primary-ink"
            accessibilityLabel="查看更新"
            onPress={() => {
              aboutRequested.set(true);
              openSettings();
            }}
          />
        </If>
        <IconButton
          size="sm"
          icon={SettingsIcon}
          accessibilityLabel="打开设置"
          onPress={openSettings}
        />
      </View>
    </View>
  );
}
