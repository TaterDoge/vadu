import { openUrl, platform, type Point, signal } from 'nsh';
import { displays } from 'nsh/desktop';
import { Pointer, type PointerPosition } from 'vadu-pointer';

export const accessibilitySupported = platform.os === 'macos';
export const selectionListenerReady = signal<boolean | null>(null);

export const pointerSupported =
  platform.os === 'macos' ||
  platform.os === 'windows' ||
  (platform.os === 'linux' && Pointer.supported());

export function screenPoint(
  point: PointerPosition,
  screens: readonly Pick<
    ReturnType<typeof displays>[number],
    'id' | 'bounds' | 'scaleFactor'
  >[],
): Point | null {
  if (point.displayId) {
    const screen = screens.find((item) => item.id === point.displayId);
    if (!screen || !(screen.scaleFactor > 0)) return null;
    return {
      x: screen.bounds.origin.x + point.x / screen.scaleFactor,
      y: screen.bounds.origin.y + point.y / screen.scaleFactor,
    };
  }
  // GTK 的 X11 后端对整个根窗口使用同一缩放比例。
  const scale = platform.os === 'linux' ? (screens[0]?.scaleFactor ?? 1) : 1;
  return { x: point.x / scale, y: point.y / scale };
}

/** 只有确认缺少权限才引导；坐标不可用或检测失败不等于未授权。 */
export function pointerPosition(): Point | 'denied' | null {
  if (!pointerSupported) return null;
  try {
    const point = Pointer.position();
    if (point) return screenPoint(point, displays());
    return accessibilitySupported && !Pointer.accessibilityGranted()
      ? 'denied'
      : null;
  } catch {
    return null;
  }
}

export function openAccessibilitySettings() {
  return openUrl(
    'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
  );
}
