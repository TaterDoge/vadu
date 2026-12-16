import { updateSettings } from '../store';
import {
  decodeGeneral,
  excludedLanguageForTarget,
  type GeneralSettings,
} from './config';

export function setGeneral(patch: Partial<GeneralSettings>) {
  return updateSettings('general', (settings) => {
    const previous = settings.general;
    const general = decodeGeneral({ ...previous, ...patch });
    if (
      general.defaultTargetLanguage !== previous.defaultTargetLanguage &&
      patch.selectionExcludedLanguage === undefined
    ) {
      general.selectionExcludedLanguage = excludedLanguageForTarget(
        general.defaultTargetLanguage,
      );
    }
    settings.general = general;
  });
}
