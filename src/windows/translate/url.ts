import { isLanguage } from '../../feature/language/catalog';
import { translateText } from './open';

export function translateFromUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return;
  }
  if (
    url.protocol !== 'vadu:' ||
    url.host !== 'translate' ||
    (url.pathname && url.pathname !== '/') ||
    url.username ||
    url.password
  ) {
    return;
  }

  const text = url.searchParams.get('text');
  if (text === null) return;
  const target = url.searchParams.get('target');
  translateText(
    text,
    target !== null && isLanguage(target) ? target : undefined,
  );
}
