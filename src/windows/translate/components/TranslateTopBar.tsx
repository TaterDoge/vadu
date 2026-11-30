import { Pin, Settings as SettingsIcon } from 'lucide';
import { effect, signal, View } from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { IconButton } from '@/components/ui/button';

import { openSettings } from '../../settings/open';

export const toolbarHeight = 28;

// 固定状态跨窗口重开保留，由窗口自身决定层级与失焦隐藏。
export const pinned = signal(false);

export function toggleTranslatePin() {
  pinned.set(!pinned());
}

export function TranslateTopBar() {
  const window = currentWindow();

  effect(() => window.set({ level: pinned() ? 'aboveDock' : 'normal' }));

  return (
    <View
      testID="translation-toolbar"
      class="shrink-0 flex-row items-center justify-between px-2"
      style={{ height: toolbarHeight }}
      desktop={{ windowDrag: true }}
    >
      <IconButton
        size="sm"
        icon={Pin}
        accessibilityLabel={pinned() ? '取消固定窗口' : '固定窗口'}
        selected={pinned()}
        onPress={toggleTranslatePin}
      />
      <IconButton
        size="sm"
        icon={SettingsIcon}
        accessibilityLabel="打开设置"
        onPress={openSettings}
      />
    </View>
  );
}
