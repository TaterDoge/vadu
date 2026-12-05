import { Pin, Settings as SettingsIcon } from 'lucide';
import { effect, View } from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { IconButton } from '@/components/ui/button';

import { openSettings } from '../../settings/open';
import { useTranslationWorkspace } from '../translation-workspace';

export const toolbarHeight = 28;

export function TranslateTopBar() {
  const { pinned, togglePin } = useTranslationWorkspace();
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
        onPress={togglePin}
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
