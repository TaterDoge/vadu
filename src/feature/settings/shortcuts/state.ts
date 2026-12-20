import { computed, signal } from 'nsh';

import { currentSettings } from '../store';

export const shortcutRecording = signal(false);
export const registrationResults = signal<Record<string, string>>({});

// 开关、空键位和录入状态由配置直接决定，只保留系统实际返回的注册结果。
export const shortcutStatus = computed(() => {
  const bindings = currentSettings()?.shortcuts;
  const results = registrationResults();
  if (!bindings) return results;
  const status: Record<string, string> = {};
  for (const { id, global, enabled, keystroke } of bindings) {
    if (!global) continue;
    if (!enabled) status[id] = '已关闭';
    else if (!keystroke) status[id] = '未绑定';
    else if (shortcutRecording()) status[id] = '录入期间已暂停';
    else status[id] = results[id] ?? '正在注册…';
  }
  return status;
});
