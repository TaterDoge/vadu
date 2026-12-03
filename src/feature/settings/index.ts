import { setAppearance } from './appearance/commands';
import { setGeneral } from './general/commands';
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
export {
  captureShortcutKeys,
  GLOBAL_SHORTCUT_ID,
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
  checkProfile,
  readProfile,
  readProfileKey,
  saveProfile,
  removeProfile,
  orderProfiles,
};
