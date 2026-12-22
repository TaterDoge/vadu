import { ArrowUp, Pin, Settings as SettingsIcon } from 'lucide';
import { Text, View } from 'nsh';

import { Button, IconButton } from '@/components/ui/button';
import { Toggle } from '@/components/ui/toggle';
import { Icon } from '@/lib/ui/icons';
import { alpha, isDark } from '@/lib/ui/theme';

import { accentPalettes } from '../../../feature/settings/appearance/palette';
import { updater } from '../../../feature/updater';
import { aboutRequested, openSettings } from '../../settings/open';
import { useTranslationWorkspace } from '../translation-workspace';

export const toolbarHeight = 28;

export function TranslateTopBar() {
  const updateColor = () => accentPalettes[isDark() ? 'dark' : 'light'].violet;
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
          <Button
            testID="translation-update"
            size="sm"
            variant="ghost"
            accessibilityLabel="查看更新"
            style={{
              height: 22,
              borderRadius: 11,
              borderWidth: 1,
              borderColor: alpha(updateColor(), 0.3),
              backgroundColor: alpha(updateColor(), 0.06),
              paddingHorizontal: 7,
            }}
            hoverStyle={{ backgroundColor: alpha(updateColor(), 0.12) }}
            onPress={() => {
              aboutRequested.set(true);
              openSettings();
            }}
          >
            <View class="flex-row items-center gap-1">
              <Icon icon={ArrowUp} size={12} tint={updateColor()} />
              <Text
                class="text-xs font-semibold"
                style={{ color: updateColor() }}
              >
                更新
              </Text>
            </View>
          </Button>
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
