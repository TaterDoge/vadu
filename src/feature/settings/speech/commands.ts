import { updateSettings } from '../store';
import { decodeSpeechProvider, type SpeechProvider } from './config';

export function setSpeechProvider(provider: SpeechProvider) {
  return updateSettings('speechProvider', (settings) => {
    settings.speechProvider = decodeSpeechProvider(provider);
  });
}
