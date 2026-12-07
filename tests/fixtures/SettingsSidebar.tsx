import { host } from 'nsh';

import '../../App';
import { openTranslateWindow } from '../../src/windows/translate/open';

host.on('open-translate', openTranslateWindow);
setTimeout(openTranslateWindow, 0);
