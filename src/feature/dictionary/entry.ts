const fields = [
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

type Field = (typeof fields)[number];
export type DictionaryEntry = Record<Field, string>;

export const dictionarySchema = {
  title: 'DictionaryEntry',
  type: 'object',
  properties: Object.fromEntries(
    fields.map((name) => [name, { type: 'string' }]),
  ),
  required: fields,
  additionalProperties: false,
};

export const DICTIONARY_MAX_LENGTH = 64 * 1024;

function invalid(): never {
  throw new Error('词典数据格式无效');
}

function isField(key: string): key is Field {
  return Object.hasOwn(dictionarySchema.properties, key);
}

function readString(token: string): string {
  try {
    return JSON.parse(token);
  } catch {
    invalid();
  }
}

export function createDictionaryParser() {
  const entry: Partial<DictionaryEntry> = {};
  let size = 0;
  let fenced = false;
  let expected = '{';
  let key: Field | undefined;
  let token = '';
  let escaped = false;

  function push(delta: string) {
    size += delta.length;
    if (size > DICTIONARY_MAX_LENGTH) throw new Error('词典数据过长');
    let changed = false;
    for (const char of delta) {
      // 只定位完整字符串的边界，转义与 Unicode 交给 JSON.parse。
      if (token) {
        token += char;
        if (!escaped && char === '"') {
          const value = readString(token);
          token = '';
          if (!key) {
            if (!isField(value) || Object.hasOwn(entry, value)) invalid();
            key = value;
            expected = ':';
          } else {
            entry[key] =
              key === 'difficulty' && !/^[ABC][12]$/.test(value) ? '' : value;
            key = undefined;
            changed = true;
            expected = Object.keys(entry).length === fields.length ? '}' : ',';
          }
          continue;
        }
        escaped = !escaped && char === '\\';
        continue;
      }
      if (
        /[ \r\n\t]/.test(char) &&
        (expected === '```' || (expected.length <= 1 && expected !== '`'))
      )
        continue;
      if (char === '`' && expected === '{' && !fenced) {
        fenced = true;
        expected = '``json{';
        continue;
      }
      if (char !== expected[0]) invalid();
      if (expected.length > 1) expected = expected.slice(1);
      else if (char === '"') token = char;
      else if (char === '}') expected = fenced ? '```' : '';
      else if (char === '`') expected = '';
      else expected = '"';
    }
    return changed ? { ...entry } : undefined;
  }

  function finish(): DictionaryEntry {
    if (
      expected ||
      !entry.term?.trim() ||
      !entry.translation?.trim() ||
      !entry.definition?.trim()
    )
      invalid();
    // 只有全部字段都已读完且没有重复，才会接受右花括号。
    return entry as DictionaryEntry;
  }

  return { push, finish, complete: () => expected === '' };
}
