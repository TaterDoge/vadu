import { expect, test } from 'nsh/test';

import {
  getLanguage,
  isLanguage,
  languages,
} from '../src/feature/language/catalog';
import {
  detectableLanguages,
  detectLanguage,
} from '../src/feature/language/detection';
import { languageCodeFromLocale } from '../src/feature/settings/general/config';

test('BCP 47 系统语言映射为翻译语言代码', () => {
  expect(languageCodeFromLocale('en-US')).toBe('en');
  expect(languageCodeFromLocale('zh-Hans-CN')).toBe('zh-Hans');
  expect(languageCodeFromLocale('zh-TW')).toBe('zh-Hant');
  expect(languageCodeFromLocale('de-DE')).toBe('de');
  expect(languageCodeFromLocale('unsupported-XX')).toBe('en');
});

test('自动识别中英日韩', () => {
  expect(detectLanguage('你好，世界！')).toBe('zh-Hans');
  expect(detectLanguage('我们今天去哪里？')).toBe('zh-Hans');
  expect(detectLanguage('こんにちは')).toBe('ja');
  expect(detectLanguage('안녕하세요')).toBe('ko');
  expect(detectLanguage('Hello, world!')).toBe('en');
});

test('划词排除列表在各平台使用相同的七种语言', () => {
  expect(detectableLanguages).toEqual([
    'zh-Hans',
    'en',
    'fr',
    'de',
    'ja',
    'ko',
    'es',
  ]);
});

test('自动识别将纯汉字和繁体中文统一按简体返回', () => {
  expect(detectLanguage('繁體中文測試內容')).toBe('zh-Hans');
  expect(detectLanguage('我們今天去哪裡？')).toBe('zh-Hans');
  expect(detectLanguage('日本語')).toBe('zh-Hans');
});

test('混排短句优先识别中日韩文字，英文长句保留英语', () => {
  expect(detectLanguage('Hello 你好')).toBe('zh-Hans');
  expect(
    detectLanguage('This is a long English sentence with one 中文 word'),
  ).toBe('en');
  expect(detectLanguage('こんにちは Hello world')).toBe('ja');
  expect(detectLanguage('오늘은 Apple 발표일입니다')).toBe('ko');
});

test('自动识别法语、德语和西班牙语', () => {
  expect(
    detectLanguage(
      'Bonjour, je voudrais réserver une table pour deux personnes.',
    ),
  ).toBe('fr');
  expect(detectLanguage('Guten Morgen, ich hätte gerne einen Kaffee.')).toBe(
    'de',
  );
  expect(
    detectLanguage('Hola, me gustaría reservar una mesa para dos personas.'),
  ).toBe('es');
});

test('没有可识别文字时返回 null', () => {
  expect(detectLanguage('')).toBe(null);
  expect(detectLanguage('12345 !!!')).toBe(null);
  expect(detectLanguage('🍎 123')).toBe(null);
});

test('连续识别不累积上次的文本，低置信度拉丁短词可按英语朗读', () => {
  expect(detectLanguage('Guten Morgen, ich hätte gerne einen Kaffee.')).toBe(
    'de',
  );
  expect(detectLanguage('a')).toBe('en');
  expect(detectLanguage('hello')).toBe('en');
});

test('语言注册表覆盖翻译 API 的语言列表', () => {
  expect(languages.length).toBe(188);
  expect(new Set(languages.map(({ value }) => value)).size).toBe(
    languages.length,
  );
  for (const language of languages) {
    expect(isLanguage(language.value)).toBe(true);
    expect(language.title).not.toBe('');
    expect(language.promptName).not.toBe('');
  }
  expect(isLanguage('auto')).toBe(false);
  expect(isLanguage('not-a-language')).toBe(false);
});

test('核心语言在所有朗读服务里都有映射', () => {
  for (const code of ['zh-Hans', 'zh-Hant', 'en', 'ja', 'ko'] as const) {
    const { speech } = getLanguage(code);
    expect(speech.google).not.toBe(undefined);
    expect(speech.baidu).not.toBe(undefined);
    expect(speech.youdao).not.toBe(undefined);
    expect(speech.bing?.locale).not.toBe(undefined);
    expect(speech.bing?.voice).not.toBe(undefined);
    expect(speech.system).not.toBe(undefined);
  }
});

test('没有验证过映射的语言不登记朗读服务', () => {
  const th = getLanguage('th').speech;
  expect(th.google).toBe('th');
  expect(th.youdao).toBe('th');
  expect(th.bing).toEqual({ locale: 'th-TH', voice: 'Niwat' });
  // 百度只开放中英日韩乌，没有泰语。
  expect(th.baidu).toBe(undefined);
  expect(getLanguage('ab').speech).toEqual({});
});
