import { setAppearance } from './appearance/commands';
import { setGeneral } from './general/commands';
import { setOcrPreserveLayout } from './ocr/commands';
import {
  importTranslationPrompts,
  removeTranslationPrompt,
  saveTranslationPrompt,
  selectTranslationPrompt,
} from './prompts/commands';
import {
  duplicateProfile,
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
import { currentSettings, loadSettings, readSettings } from './store';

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
  load: loadSettings,
  read: readSettings,
  current: currentSettings,
  setAppearance,
  setGeneral,
  setShortcut,
  resetShortcut,
  setShortcutEnabled,
  setSpeechProvider,
  setOcrPreserveLayout,
  saveTranslationPrompt,
  selectTranslationPrompt,
  removeTranslationPrompt,
  importTranslationPrompts,
  checkProfile,
  duplicateProfile,
  readProfile,
  readProfileKey,
  saveProfile,
  removeProfile,
  orderProfiles,
};
