import { setAppearance } from './appearance/commands';
import { setGeneral } from './general/commands';
import { setOcrPreserveLayout } from './ocr/commands';
import {
  orderProfiles,
  readProfile,
  readProfileKey,
  removeProfile,
  saveProfile,
} from './providers/commands';
import { checkProfile } from './providers/config';
import {
  resetShortcut,
  setShortcut,
  setShortcutEnabled,
} from './shortcuts/commands';
import { setSpeechProvider } from './speech/commands';
import { currentSettings, readSettings } from './store';

export { providerConnectionsSupported } from './providers/commands';
export { defaultOcr, type OcrSettings } from './ocr/config';
export {
  captureShortcutKeys,
  isGlobalShortcut,
  type ShortcutBinding,
} from './shortcuts/config';
export { type SpeechProvider, systemSpeechSupported } from './speech/config';
export type { AppSettings } from './store';
export { SettingsError, settingsErrorMessage } from './validation';

export const Settings = {
  read: readSettings,
  current: currentSettings,
  setAppearance,
  setGeneral,
  setShortcut,
  resetShortcut,
  setShortcutEnabled,
  setSpeechProvider,
  setOcrPreserveLayout,
  checkProfile,
  readProfile,
  readProfileKey,
  saveProfile,
  removeProfile,
  orderProfiles,
};
