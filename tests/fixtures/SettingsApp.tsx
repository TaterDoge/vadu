import { host, Text } from 'nsh';
import { Window } from 'nsh/desktop';

import current from '../../changelog/current.json';

import '../../App';
import { updater } from '../../src/feature/updater';
import { aboutRequested, openSettings } from '../../src/windows/settings/open';
import { openTranslateWindow } from '../../src/windows/translate/open';

// 模拟用户从菜单栏明确选择「打开设置」，与系统 reopen 区分。
host.on('open-settings', openSettings);

// 普通窗口夺取焦点会触发自动隐藏，翻译浮窗接管焦点时则保留设置窗口。
host.on('focus-other-window', () => {
  const id = 'other-window';
  const other =
    Window.get(id) ?? Window.open(() => <Text>其他窗口</Text>, { id });
  other.focus();
});

// 模拟从托盘打开已发现更新的页面，不发起真实网络请求。
function showUpdate(mode: 'single' | 'many' | 'bad' = 'many') {
  const [major, minor, patch] = current.version.split('.').map(Number);
  const version = (n: number) => `${major}.${minor}.${patch + n}`;
  const releases = [
    current,
    {
      version: version(1),
      changes: [
        {
          type: 'feature',
          scope: 'ocr',
          description: '支持框选截图后直接复制识别出的文字。',
        },
        {
          type: 'improvement',
          scope: 'translation',
          description: '改进翻译窗口',
        },
        {
          type: 'fix',
          scope: 'providers',
          description: '修复切换模型后偶尔无法重新翻译的问题。',
        },
        {
          type: 'fix',
          scope: 'translation',
          description: '修复固定翻译窗口后无法输入的问题。',
        },
      ],
    },
    {
      version: version(2),
      changes: [
        {
          type: 'feature',
          scope: 'translation',
          description: '支持快速切换目标语言。',
        },
        {
          type: 'improvement',
          scope: 'translation',
          description:
            '流式翻译期间，保留用户的滚动位置，浏览较早的段落时不再自动跳到底部。',
        },
        {
          type: 'performance',
          scope: 'ocr',
          description: '减少截图识别时的内存占用。',
        },
        {
          type: 'fix',
          scope: 'ocr',
          description: '修复多屏幕截图选区偏移的问题。',
        },
      ],
    },
  ];
  updater.update.set({
    version: version(mode === 'single' ? 1 : 2),
    notes:
      mode === 'bad'
        ? 'invalid'
        : JSON.stringify({
            releases: mode === 'single' ? releases.slice(0, 2) : releases,
          }),
    canInstall: true,
    shell: false,
    url: 'https://example.org/vadu.zip',
  });
  updater.phase.set('available');
  aboutRequested.set(true);
  openSettings();
}
host.on('show-update', () => showUpdate());
host.on('bad-notes', () => showUpdate('bad'));
host.on('single-update', () => showUpdate('single'));

host.on('open-translate', openTranslateWindow);
host.on('download-ready', () => updater.phase.set('ready'));
