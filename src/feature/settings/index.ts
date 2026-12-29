import { setAppearance } from './appearance/commands';
import { createBackup, prepareRestore } from './backup/commands';
import { readWebDav, saveWebDav } from './backup/webdav';
import {
  removeDictionaryPrompt,
  saveDictionaryPrompt,
  selectDictionaryPrompt,
  setDictionaryAutomatic,
} from './dictionary/commands';
import { setGeneral } from './general/commands';
import {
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
  saveModelThinking,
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
import {
  currentSettings,
  loadSettings,
  readSettings,
  updateSettings,
} from './store';
import { decodeUpdater, type UpdatePreferences } from './updater';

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
  createBackup,
  prepareRestore,
  readWebDav,
  saveWebDav,
  load: loadSettings,
  read: readSettings,
  current: currentSettings,
  setAppearance,
  setUpdater,
  setGeneral,
  setShortcut,
  resetShortcut,
  setShortcutEnabled,
  setSpeechProvider,
  setUtilityModel,
  saveTranslationPrompt,
  selectTranslationPrompt,
  removeTranslationPrompt,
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
  saveModelThinking,
  removeProfile,
  orderProfiles,
};

function setUpdater(patch: Partial<UpdatePreferences>) {
  return updateSettings('updater', (settings) => {
    settings.updater = decodeUpdater({ ...settings.updater, ...patch });
  });
}
