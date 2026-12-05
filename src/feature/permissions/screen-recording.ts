import { openUrl, platform } from 'nsh';
import { ScreenCapture } from 'vadu-ocr';

export const screenRecordingSupported = platform.os === 'macos';

export function screenRecordingGranted(): boolean {
  return ScreenCapture.screenRecordingGranted();
}

export async function requestScreenRecording(): Promise<boolean> {
  return ScreenCapture.requestScreenRecording();
}

export function openScreenRecordingSettings() {
  return openUrl(
    'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
  );
}
