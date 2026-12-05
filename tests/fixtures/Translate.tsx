import { mount } from 'nsh';

import { createTranslateWindowStore } from '../../src/windows/translate/translate-window-store';
import { TranslateWindow } from '../../src/windows/translate/TranslateWindow';

mount(TranslateWindow, { store: createTranslateWindowStore() });
