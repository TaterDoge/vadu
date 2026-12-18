import { Text, View } from 'nsh';

import type { ShortcutGroup } from './constants';
import { ShortcutRow } from './ShortcutRow';
import { useShortcutSettings } from './use-shortcut-settings';

export function ShortcutList(props: { groups: readonly ShortcutGroup[] }) {
  const {
    ready,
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
    <View class="gap-6">
      <Each of={props.groups}>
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
                  ready={ready()}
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
