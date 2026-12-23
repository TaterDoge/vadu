import { expect, test } from 'nsh/test';

import { createAutomaticParser } from '../src/feature/dictionary/automatic';
import {
  createDictionaryParser,
  DICTIONARY_MAX_LENGTH,
  type DictionaryEntry,
  dictionarySchema,
} from '../src/feature/dictionary/entry';

const FIELD_ORDER = [
  'translation',
  'definition',
  'term',
  'phonetic',
  'partOfSpeech',
  'example',
  'exampleTranslation',
  'etymology',
  'synonyms',
  'difficulty',
] as const;

const entry: DictionaryEntry = {
  term: 'resilient',
  phonetic: '/rɪˈzɪliənt/',
  partOfSpeech: 'adj.',
  translation: '坚韧的',
  definition: 'able to recover quickly from difficulty',
  example: 'She stayed resilient through the changes.',
  exampleTranslation: '她在变化中始终保持坚韧。',
  etymology: '源自拉丁语 resilire，意为弹回。',
  synonyms: 'tough 更强调承受压力，resilient 更强调恢复能力。',
  difficulty: 'B2',
};

const blankEntry: DictionaryEntry = {
  term: 'term',
  phonetic: '',
  partOfSpeech: '',
  translation: 'translation',
  definition: 'definition',
  example: '',
  exampleTranslation: '',
  etymology: '',
  synonyms: '',
  difficulty: '',
};

test('自动模式逐段解码译文，保留换行、引号、反斜线和跨段代理对', () => {
  const parser = createAutomaticParser();
  const source =
    ' ```json\n { "result" : "A\\n\\\"B\\\"\\\\\\ud83d\\ude00" }\n``` ';
  const chunks = [];
  for (const char of source) {
    const chunk = parser.push(char);
    if (chunk) chunks.push(chunk);
  }
  expect(chunks).toEqual(['A', '\n', '"', 'B', '"', '\\', '😀']);
  expect(parser.finish()).toBe(chunks.join(''));
});

test('自动模式的长译文不受词条大小限制，词条继续校验全部字段', () => {
  const text = '原文'.repeat(DICTIONARY_MAX_LENGTH);
  const translation = createAutomaticParser();
  expect(translation.push(JSON.stringify({ result: text }))).toBe(text);
  expect(translation.finish()).toBe(text);

  const parser = createAutomaticParser();
  const source = JSON.stringify({ result: entry });
  for (const char of source) parser.push(char);
  expect(parser.finish()).toEqual(entry);
});

test('自动模式拒绝错误类型、不完整输出、重复字段和额外正文', () => {
  for (const raw of [
    'private upstream response',
    '{"text":"译文"}',
    '{"result":null}',
    '{"result":" "}',
    '{"result":{"term":"你好"}}',
    '{"result":"译文"',
    '{"result":"译文","result":"重复"}',
    '{"result":"译文"}private',
    '{"result":"\\u12xx"}',
    '```json\n{"result":"译文"}',
  ]) {
    const parser = createAutomaticParser();
    expect(() => {
      parser.push(raw);
      parser.finish();
    }).toThrow();
  }
});

test('schema 固定十个字符串字段并禁止额外字段', () => {
  expect(dictionarySchema.title).toBe('DictionaryEntry');
  expect(dictionarySchema.type).toBe('object');
  expect(dictionarySchema.additionalProperties).toBe(false);
  expect(Object.keys(dictionarySchema.properties)).toEqual(FIELD_ORDER);
  expect(dictionarySchema.required).toEqual(FIELD_ORDER);
  for (const field of FIELD_ORDER) {
    expect(dictionarySchema.properties[field]).toEqual({ type: 'string' });
  }
});

test('纯 JSON 支持乱序字段，完整字段出现时返回累计快照', () => {
  const source = JSON.stringify({
    exampleTranslation: entry.exampleTranslation,
    synonyms: entry.synonyms,
    difficulty: entry.difficulty,
    etymology: entry.etymology,
    translation: entry.translation,
    definition: entry.definition,
    example: entry.example,
    phonetic: entry.phonetic,
    term: entry.term,
    partOfSpeech: entry.partOfSpeech,
  });
  const parser = createDictionaryParser();
  expect(parser.push(source)).toEqual(entry);
  expect(parser.push('')).toBeUndefined();
  expect(parser.finish()).toEqual(entry);
});

test('逐字符分段时每完成一个字段返回一次快照，旧快照不被修改', () => {
  const source = '```json\n' + JSON.stringify(entry, null, 2) + '\n```';
  const parser = createDictionaryParser();
  const snapshots: Partial<DictionaryEntry>[] = [];
  for (const char of source) {
    const snapshot = parser.push(char);
    if (snapshot) snapshots.push(snapshot);
  }

  expect(snapshots.map((snapshot) => Object.keys(snapshot).length)).toEqual([
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  ]);
  expect(snapshots.at(-1)).toEqual(entry);
  expect(snapshots[0]).toEqual({ term: entry.term });
  expect(parser.finish()).toEqual(entry);
});

test('重复字段拒绝覆盖已显示的释义', () => {
  const parser = createDictionaryParser();
  expect(parser.push('{"definition":"first"')).toEqual({ definition: 'first' });
  expect(() => parser.push(',"definition":"second"')).toThrow(
    '词典数据格式无效',
  );
});

test('字符串反转义覆盖引号、控制符、Unicode 与代理对', () => {
  const source =
    '{"term":"caf\\u00e9 \\"quote\\" \\\\ slash\\/",' +
    '"phonetic":"/kæˈfeɪ/",' +
    '"partOfSpeech":"n.",' +
    '"translation":"咖啡馆",' +
    '"definition":"line\\nnext\\ttab",' +
    '"example":"\\ud83d\\ude00 \\u4f60\\u597d",' +
    '"exampleTranslation":"你好","etymology":"","synonyms":"",' +
    '"difficulty":"A1"}';
  const parser = createDictionaryParser();
  for (const char of source) parser.push(char);

  expect(parser.finish()).toEqual({
    term: 'café "quote" \\ slash/',
    phonetic: '/kæˈfeɪ/',
    partOfSpeech: 'n.',
    translation: '咖啡馆',
    definition: 'line\nnext\ttab',
    example: '😀 你好',
    exampleTranslation: '你好',
    etymology: '',
    synonyms: '',
    difficulty: 'A1',
  });
});

test('接受完整 json 围栏与外围空白，拒绝围栏前后闲话', () => {
  const source = ' \n```json\n' + JSON.stringify(entry) + '\n```\n ';
  const parser = createDictionaryParser();
  expect(parser.push(source)).toEqual(entry);
  expect(parser.finish()).toEqual(entry);

  expect(() =>
    createDictionaryParser().push(
      'Here is the result: ```json\n' + JSON.stringify(entry) + '\n```',
    ),
  ).toThrow('词典数据格式无效');
  expect(() =>
    createDictionaryParser().push(
      '```json\n' + JSON.stringify(entry) + '\n```\nDone',
    ),
  ).toThrow('词典数据格式无效');
});

test('拒绝额外字段及嵌套对象', () => {
  const source = JSON.stringify({
    note: { tags: ['one', 2, true, null] },
    ...entry,
  });
  const parser = createDictionaryParser();
  expect(() => parser.push(source)).toThrow('词典数据格式无效');
});

test('difficulty 只保留支持的等级，其他值隐去为空', () => {
  for (const difficulty of ['', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']) {
    const parser = createDictionaryParser();
    parser.push(JSON.stringify({ ...entry, difficulty }));
    expect(parser.finish().difficulty).toBe(difficulty);
  }
  for (const difficulty of ['B3', 'a1', ' C1 ']) {
    const parser = createDictionaryParser();
    parser.push(JSON.stringify({ ...entry, difficulty }));
    expect(parser.finish().difficulty).toBe('');
  }
});

test('finish 校验必需字段、空值与非字符串值', () => {
  const parse = (value: unknown) => {
    const parser = createDictionaryParser();
    parser.push(JSON.stringify(value));
    return parser.finish();
  };

  expect(parse(blankEntry)).toEqual(blankEntry);
  expect(() => parse({ ...blankEntry, term: '' })).toThrow('词典数据格式无效');
  expect(() => parse({ ...blankEntry, translation: '   ' })).toThrow(
    '词典数据格式无效',
  );
  expect(() => parse({ ...blankEntry, definition: '   ' })).toThrow(
    '词典数据格式无效',
  );
  expect(() => parse({ term: 'term', definition: 'definition' })).toThrow(
    '词典数据格式无效',
  );

  const parser = createDictionaryParser();
  expect(() => parser.push('{"term":1')).toThrow('词典数据格式无效');
});

test('格式错误、截断与空输入抛出固定安全错误，不泄露响应原文', () => {
  const malformed = [
    '{"term":"alpha",}',
    '{"term" "alpha"}',
    '{"term":"alpha" "definition":"beta"}',
    '{"term":"secret payload"',
    '```json\n{"term":"x"}',
    'Not JSON',
    '```json\n{"term":"x"}\n``` trailing',
  ];

  for (const sample of malformed) {
    const parser = createDictionaryParser();
    let error: unknown;
    try {
      parser.push(sample);
      parser.finish();
    } catch (caught) {
      error = caught;
    }
    expect(error instanceof Error).toBe(true);
    expect((error as Error).message).toBe('词典数据格式无效');
    expect((error as Error).message).not.toContain('secret payload');
  }

  for (const sample of ['', '   ', '{"term":"x"', '{"term":"x",']) {
    const parser = createDictionaryParser();
    parser.push(sample);
    expect(() => parser.finish()).toThrow('词典数据格式无效');
  }
});

test('累计输入限制在 DICTIONARY_MAX_LENGTH，边界内可完成', () => {
  const body = JSON.stringify(entry);
  const atLimit = body + ' '.repeat(DICTIONARY_MAX_LENGTH - body.length);
  expect(atLimit.length).toBe(DICTIONARY_MAX_LENGTH);

  const parser = createDictionaryParser();
  expect(parser.push(atLimit)).toEqual(entry);
  expect(parser.finish()).toEqual(entry);

  const split = createDictionaryParser();
  split.push(body);
  split.push(' '.repeat(DICTIONARY_MAX_LENGTH - body.length));
  expect(split.finish()).toEqual(entry);

  const overflow = createDictionaryParser();
  overflow.push(body);
  expect(() =>
    overflow.push(' '.repeat(DICTIONARY_MAX_LENGTH - body.length + 1)),
  ).toThrow('词典数据过长');

  const oversized = createDictionaryParser();
  expect(() => oversized.push('x'.repeat(DICTIONARY_MAX_LENGTH + 1))).toThrow(
    '词典数据过长',
  );
});
