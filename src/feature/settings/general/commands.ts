import { updateSettings } from '../store';
import { decodeGeneral, type GeneralSettings } from './config';

export function setGeneral(patch: Partial<GeneralSettings>) {
  return updateSettings((settings) => {
    settings.general = decodeGeneral({ ...settings.general, ...patch });
  });
}
