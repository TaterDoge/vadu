import type { KubaiIconName } from '../../../../components/KubaiIcon';

export type ShortcutGroupItem = {
  id: string;
  title: string;
  description: string;
  icon: KubaiIconName;
  fixedKeys?: string[];
};

export type ShortcutGroup = {
  title: string;
  items: ShortcutGroupItem[];
};

export const globalShortcutGroup: ShortcutGroup = {
  title: '全局快捷键',
  items: [
    {
      id: 'toggle-translate',
      title: '唤起翻译浮窗',
      description: '唤起并聚焦翻译窗口，未固定时失焦自动隐藏',
      icon: 'keyboard',
    },
    {
      id: 'ocr-translate',
      title: 'OCR 翻译',
      description: '框选屏幕区域识别文字，打开翻译窗口并立即翻译',
      icon: 'scan-text',
    },
    {
      id: 'ocr-copy',
      title: 'OCR 复制',
      description: '框选屏幕区域识别文字并复制到剪贴板，不打开窗口',
      icon: 'copy',
    },
  ],
};

export const inWindowShortcutGroup: ShortcutGroup = {
  title: '局内快捷键',
  items: [
    {
      id: 'open-settings',
      title: '浮窗内打开设置',
      description: '在翻译浮窗内打开设置页面，仅浮窗聚焦时生效',
      icon: 'settings',
    },
    {
      id: 'pin-translate',
      title: '浮窗内切换固定窗口',
      description: '固定后保持置顶，再按一次恢复失焦自动隐藏',
      icon: 'pin',
    },
    {
      id: 'copy-translation',
      title: '复制译文',
      description: '未选中文字时，复制第一个翻译源的译文',
      icon: 'copy',
    },
    {
      id: 'hide-translate',
      title: '隐藏翻译浮窗',
      description: '快速连按两次 Esc，仅翻译浮窗聚焦时生效',
      icon: 'eye-off',
      fixedKeys: ['Esc', 'Esc'],
    },
  ],
};

export const shortcutGroups: ShortcutGroup[] = [
  globalShortcutGroup,
  inWindowShortcutGroup,
];
