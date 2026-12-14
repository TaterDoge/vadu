import { openUrl, platform } from 'nsh';
import { ScreenCapture } from 'vadu-ocr';

export const screenRecordingSupported = platform.os === 'macos';

export function screenRecordingGranted(): boolean {
  return ScreenCapture.screenRecordingGranted();
}

/** 只有确认缺少权限才引导；检测失败不等于未授权。 */
export async function screenRecordingPermissionMissing(): Promise<boolean> {
  if (!screenRecordingSupported) return false;
  try {
    return !(await screenRecordingGranted());
  } catch {
    return false;
  }
}

export async function requestScreenRecording(): Promise<boolean> {
  return ScreenCapture.requestScreenRecording();
}

export function openScreenRecordingSettings() {
  return openUrl(
    'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
  );
}
