import { openUrl, platform, type Point } from 'nsh';
import { Pointer } from 'vadu-pointer';

export const accessibilitySupported = platform.os === 'macos';

/** 只有确认缺少权限才引导；坐标不可用或检测失败不等于未授权。 */
export function pointerPosition(): Point | 'denied' | null {
  if (!accessibilitySupported) return null;
  try {
    const point = Pointer.position();
    if (point) return point;
    return Pointer.accessibilityGranted() ? null : 'denied';
  } catch {
    return null;
  }
}

export function openAccessibilitySettings() {
  return openUrl(
    'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
  );
}
