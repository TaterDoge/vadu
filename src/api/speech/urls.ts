import { createHash } from 'crypto';

import { speechChunks } from './chunks';

export function* googleSpeechUrls(text: string, language: string) {
  const locale =
    language === 'zh-Hans'
      ? 'zh-CN'
      : language === 'zh-Hant'
        ? 'zh-TW'
        : language;
  // 给实测约 200 字符的接口上限留出余量。
  for (const chunk of speechChunks(text, 180)) {
    const url = new URL('https://translate.google.com/translate_tts');
    url.searchParams.set('client', 'tw-ob');
    url.searchParams.set('ie', 'UTF-8');
    url.searchParams.set('q', chunk);
    url.searchParams.set('tl', locale);
    yield url.href;
  }
}

const baiduLanguages: Record<string, string> = {
  'zh-Hans': 'zh',
  'zh-Hant': 'zh', // gettts 的 cht 返回 403，zh 可直接朗读繁体文本。
  en: 'en',
  ja: 'jp',
  ko: 'kor',
};

export function* baiduSpeechUrls(text: string, language: string) {
  const lan = baiduLanguages[language];
  // 为中文长文本的 URL 和上游长度限制留余量。
  for (const chunk of speechChunks(text, 400)) {
    const params = new URLSearchParams({
      text: chunk,
      lan,
      spd: lan === 'zh' ? '5' : '3',
      source: 'web',
    });
    yield 'https://fanyi.baidu.com/gettts?' + params;
  }
}

export function* youdaoSpeechUrls(text: string, language: string) {
  // 网页朗读接口按 600 字符截断，超出部分分段请求。
  for (const chunk of speechChunks(text, 600)) {
    yield youdaoSpeechUrl(chunk, language, Date.now());
  }
}

// 有道网页朗读的签名密钥，公开在 a8aaedb.js 的 voiceDictWeb 配置里。
const youdaoVoiceKey = 'U3uACNRWSDWdcsKm';

export function youdaoSpeechUrl(
  text: string,
  language: string,
  timestamp: number,
) {
  const le = language === 'zh-Hans' || language === 'zh-Hant' ? 'zh' : language;
  const params: Record<string, string> = {
    appVersion: '1',
    client: 'web',
    imei: '1',
    keyfrom: 'dick',
    keyid: 'voiceDictWeb',
    le,
    mid: '1',
    model: '1',
    mysticTime: String(timestamp),
    network: 'wifi',
    product: 'webdict',
    rate: '4',
    screen: '1',
    vendor: 'web',
    word: text,
    yduuid: 'abcdefg',
  };
  const keys = Object.keys(params).sort();
  const sign = createHash('md5')
    .update(
      keys.map((key) => `${key}=${params[key]}`).join('&') +
        `&key=${youdaoVoiceKey}`,
    )
    .digest('hex');
  const url = new URL('https://dict.youdao.com/pronounce/base');
  for (const key of keys) url.searchParams.set(key, params[key]);
  url.searchParams.set('sign', sign);
  url.searchParams.set('pointParam', [...keys, 'key'].join(','));
  return url.href;
}
