import { speechChunks } from './chunks';

const origin = 'https://www.bing.com';
const translator = origin + '/translator';
const voices: Record<string, [locale: string, voice: string]> = {
  'zh-Hans': ['zh-CN', 'Xiaoxiao'],
  'zh-Hant': ['zh-TW', 'HsiaoChen'],
  en: ['en-US', 'Jenny'],
  ja: ['ja-JP', 'Nanami'],
  ko: ['ko-KR', 'SunHi'],
};

async function fetchBing(
  url: string,
  accept: 'text/html' | 'audio/mpeg',
  cancellation: AbortSignal,
  form?: URLSearchParams,
) {
  const controller = new AbortController();
  const signal = AbortSignal.any([cancellation, controller.signal]);
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    signal.throwIfAborted();
    const response = await fetch(url, {
      method: form ? 'POST' : 'GET',
      headers: form
        ? {
            Accept: accept,
            'Content-Type': 'application/x-www-form-urlencoded',
            Origin: origin,
            Referer: translator,
          }
        : { Accept: accept },
      body: form?.toString(),
      redirect: 'error',
      credentials: 'omit',
      signal,
    });
    if (
      !response.ok ||
      !response.body ||
      response.headers
        .get('content-type')
        ?.split(';')[0]
        .trim()
        .toLowerCase() !== accept
    ) {
      throw new Error('Bing 朗读响应无效。');
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    const limit = (form ? 4 : 1) * 1024 * 1024;
    let length = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        signal.throwIfAborted();
        if (done) break;
        length += value.byteLength;
        if (length > limit) throw new Error('Bing 朗读响应过大。');
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    if (!length) throw new Error('Bing 朗读响应为空。');
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export async function* bingSpeechChunks(
  text: string,
  language: string,
  signal: AbortSignal,
) {
  const [locale, voice] = voices[language];
  const page = new TextDecoder().decode(
    await fetchBing(translator, 'text/html', signal),
  );
  const ig = page.match(/\bIG:\s*"([\da-f]+)"/i)?.[1];
  const iid = page.match(/\bdata-iid\s*=\s*"([\w.-]+)"/)?.[1];
  const parameters = page.match(
    /\bparams_AbusePreventionHelper\s*=\s*(\[[^\]]+\])/,
  )?.[1];
  if (!ig || !iid || !parameters) throw new Error('Bing 朗读会话无效。');
  const entry: unknown = JSON.parse(parameters);
  if (
    !Array.isArray(entry) ||
    !Number.isSafeInteger(entry[0]) ||
    entry[0] <= 0 ||
    typeof entry[1] !== 'string' ||
    !entry[1]
  ) {
    throw new Error('Bing 朗读会话无效。');
  }
  const [key, token] = entry;
  const query = new URLSearchParams({ isVertical: '1', IG: ig, IID: iid });
  const url = origin + '/tfettts?' + query;
  for (const chunk of speechChunks(text, 1000)) {
    const escaped = chunk
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
    const ssml =
      '<speak version="1.0" xml:lang="' +
      locale +
      '">' +
      '<voice name="' +
      locale +
      '-' +
      voice +
      'Neural">' +
      '<prosody rate="-10%">' +
      escaped +
      '</prosody></voice></speak>';
    yield await fetchBing(
      url,
      'audio/mpeg',
      signal,
      new URLSearchParams({ ssml, token, key: String(key) }),
    );
  }
}
