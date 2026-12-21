import { host } from 'nsh';

import '../../App';
import { openSettings } from '../../src/windows/settings/open';

// 模拟用户从菜单栏明确选择「打开设置」，与系统 reopen 区分。
host.on('open-settings', openSettings);
