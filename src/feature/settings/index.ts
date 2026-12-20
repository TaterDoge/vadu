import { setAppearance } from './appearance/commands';
import {
  removeDictionaryPrompt,
  saveDictionaryPrompt,
  selectDictionaryPrompt,
  setDictionaryAutomatic,
} from './dictionary/commands';
import { setGeneral } from './general/commands';
import {
  importTranslationPrompts,
  removeTranslationPrompt,
  saveTranslationPrompt,
  selectTranslationPrompt,
} from './prompts/commands';
import {
  duplicateProfile,
  orderProfiles,
  readProfileConnection,
  readProfileKey,
  removeProfile,
  saveProfile,
  setUtilityModel,
} from './providers/commands';
import { checkProfile } from './providers/config';
import {
  removeSentencePrompt,
  saveSentencePrompt,
  selectSentencePrompt,
} from './sentence/commands';
import {
  resetShortcut,
  setShortcut,
  setShortcutEnabled,
} from './shortcuts/commands';
import { setSpeechProvider } from './speech/commands';
import { currentSettings, loadSettings, readSettings } from './store';

export {
  type ShortcutBinding,
  captureShortcutKeys,
  isGlobalShortcut,
} from './shortcuts/config';
export {
  type SpeechProvider,
  speechProviders,
  systemSpeechSupported,
} from './speech/config';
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
  setUtilityModel,
  saveTranslationPrompt,
  selectTranslationPrompt,
  removeTranslationPrompt,
  importTranslationPrompts,
  saveDictionaryPrompt,
  selectDictionaryPrompt,
  removeDictionaryPrompt,
  setDictionaryAutomatic,
  saveSentencePrompt,
  selectSentencePrompt,
  removeSentencePrompt,
  checkProfile,
  duplicateProfile,
  readProfileConnection,
  readProfileKey,
  saveProfile,
  removeProfile,
  orderProfiles,
};
