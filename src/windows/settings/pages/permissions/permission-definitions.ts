import { platform } from 'nsh';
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
  settingsTitle: string;
  description: string;
  check: () => boolean;
  request: () => boolean | Promise<boolean>;
  openSettings: () => Promise<boolean>;
};

const accessibilityPermission: PermissionDefinition = {
  id: 'accessibility',
  title: '辅助功能',
  settingsTitle:
    Number.parseInt(platform.version, 10) >= 27
      ? '设备控制和数据访问'
      : '辅助功能',
  description: '用于划词翻译和在鼠标位置打开翻译窗口。',
  check: () => Pointer.accessibilityGranted(),
  request: () => Pointer.requestAccessibility(),
  openSettings: async () => (await openAccessibilitySettings()).opened,
};

const screenRecordingPermission: PermissionDefinition = {
  id: 'screen-recording',
  title: '屏幕录制',
  settingsTitle: '录屏与系统录音',
  description: '用于框选屏幕区域并在本机识别文字。',
  check: screenRecordingGranted,
  request: requestScreenRecording,
  openSettings: async () => (await openScreenRecordingSettings()).opened,
};

export const supportedPermissions: PermissionDefinition[] = [
  ...(accessibilitySupported ? [accessibilityPermission] : []),
  ...(screenRecordingSupported ? [screenRecordingPermission] : []),
];
