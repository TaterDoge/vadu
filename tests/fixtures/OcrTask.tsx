import { host, mount, signal, View } from 'nsh';

import { ocrModels } from '@/src/feature/ocr/models';
import { SettingsSidebar } from '@/src/windows/settings/SettingsSidebar';

const expanded = signal(true);
host.on<number>('progress', (percent) => {
  ocrModels.phase.set(
    percent < 0 ? 'failed' : percent === 100 ? 'ready' : 'base',
  );
  ocrModels.progress.set(percent === 100 ? null : percent);
});
mount(() => (
  <View class="flex-1 flex-row">
    <SettingsSidebar
      pages={[]}
      expanded={expanded}
      activeId={() => ''}
      onSelect={() => {}}
      onToggle={() => expanded.set(!expanded())}
    />
  </View>
));
