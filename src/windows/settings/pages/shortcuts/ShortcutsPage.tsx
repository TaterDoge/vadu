import { View } from 'nsh';

import { shortcutGroups } from './constants';
import { ShortcutList } from './ShortcutList';

export function ShortcutsPage() {
  return (
    <View testID="settings-shortcuts-page" class="gap-6">
      <ShortcutList groups={shortcutGroups} />
    </View>
  );
}
