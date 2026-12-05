import { Pointer } from 'vadu-pointer';

import {
  accessibilitySupported,
  openAccessibilitySettings,
} from '../../../../feature/permissions/accessibility';
import {
  openScreenRecordingSettings,
  requestScreenRecording,
  screenRecordingGranted,
  screenRecordingSupported,
} from '../../../../feature/permissions/screen-recording';

export type PermissionDefinition = {
  id: 'accessibility' | 'screen-recording';
  title: string;
  description: string;
  settingsLocation: string;
  check: () => boolean;
  request: () => boolean | Promise<boolean>;
  openSettings: () => Promise<boolean>;
};

export const accessibilityPermission: PermissionDefinition = {
  id: 'accessibility',
  title: '辅助功能',
  description: '用于划词翻译和在鼠标位置打开翻译窗口。',
  settingsLocation: '辅助功能',
  check: () => Pointer.accessibilityGranted(),
  request: () => Pointer.requestAccessibility(),
  openSettings: async () => (await openAccessibilitySettings()).opened,
};

export const screenRecordingPermission: PermissionDefinition = {
  id: 'screen-recording',
  title: '屏幕录制',
  description: '用于框选屏幕区域并在本机识别文字。',
  settingsLocation: '屏幕录制',
  check: screenRecordingGranted,
  request: requestScreenRecording,
  openSettings: async () => (await openScreenRecordingSettings()).opened,
};

export const supportedPermissions: PermissionDefinition[] = [
  ...(accessibilitySupported ? [accessibilityPermission] : []),
  ...(screenRecordingSupported ? [screenRecordingPermission] : []),
];
