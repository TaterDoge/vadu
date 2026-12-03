import { Text, View } from 'nsh';

import { shortcutGroups } from './constants';
import { ShortcutRow } from './ShortcutRow';
import { useShortcutSettings } from './use-shortcut-settings';

export function ShortcutsPage() {
  const {
    settings,
    recording,
    pending,
    bindingFor,
    toggleRecording,
    handleRecordingBlur,
    clearBlurCancellation,
    resetShortcut,
    toggleEnabled,
  } = useShortcutSettings();

  return (
    <View testID="settings-shortcuts-page" class="gap-6">
      <Each of={shortcutGroups}>
        {(group) => (
          <View class="gap-4">
            <Text
              role="header"
              accessibilityLevel={2}
              class="text-sm font-semibold text-foreground"
            >
              {group().title}
            </Text>
            <Each of={group().items}>
              {(shortcut) => (
                <ShortcutRow
                  shortcut={shortcut}
                  recording={recording}
                  binding={() => bindingFor(shortcut().id)}
                  ready={!!settings()}
                  busy={pending()}
                  onToggleRecording={toggleRecording}
                  onBlur={handleRecordingBlur}
                  onHover={clearBlurCancellation}
                  onReset={resetShortcut}
                  onToggleEnabled={toggleEnabled}
                />
              )}
            </Each>
          </View>
        )}
      </Each>
    </View>
  );
}
