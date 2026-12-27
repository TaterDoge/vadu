import { appInfo, platform, signal } from 'nsh';

import { Settings } from '../../feature/settings';
import { appStorage } from '../../feature/storage';

// 安装版的首次展示状态不随配置备份。
const packagedMac = platform.os === 'macos' && !appInfo().development;
const key = 'vadu.macOnboarding';
const pending = signal<boolean | undefined>(undefined);

export const onboardingPending = () =>
  pending() ?? Settings.current()?.general.onboardingPending ?? false;

export async function shouldIntroduce(created: boolean) {
  if (!packagedMac) return created;
  const state = await appStorage.getItem(key);
  pending.set(state !== 'done');
  return state === null;
}

export function onboardingShown() {
  if (packagedMac) void appStorage.setItem(key, 'pending').catch(() => {});
}

export async function finishOnboarding() {
  if (!packagedMac) return Settings.setGeneral({ onboardingPending: false });
  await appStorage.setItem(key, 'done');
  pending.set(false);
}
