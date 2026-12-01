import { updateSettings } from '../store';
import { decodeSpeechProvider, type SpeechProvider } from './config';

export function setSpeechProvider(provider: SpeechProvider) {
  return updateSettings((settings) => {
    settings.speechProvider = decodeSpeechProvider(provider);
  });
}
