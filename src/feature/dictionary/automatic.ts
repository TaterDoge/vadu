import {
  createDictionaryParser,
  type DictionaryEntry,
  dictionarySchema,
} from './entry';

export const automaticSchema = {
  title: 'TranslationResult',
  type: 'object',
  properties: { result: { anyOf: [{ type: 'string' }, dictionarySchema] } },
  required: ['result'],
  additionalProperties: false,
};

function invalid(): never {
  throw new Error('自动翻译结果格式无效');
}

export function createAutomaticParser() {
  const dictionary = createDictionaryParser();
  let state: 'header' | 'value' | 'entry' | 'text' | 'end' = 'header';
  let fenced = false;
  let header = '';
  let tail = '';
  let escape = '';
  let text = '';
  let pending = '';

  function push(delta: string) {
    let snapshot: Partial<DictionaryEntry> | undefined;
    for (const char of delta) {
      if (state === 'entry') {
        snapshot = dictionary.push(char) ?? snapshot;
        if (dictionary.complete()) state = 'end';
        continue;
      }
      if (state === 'text') {
        if (escape) {
          escape += char;
          if (escape[1] === 'u' && escape.length < 6) continue;
          try {
            pending += JSON.parse(`"${escape}"`);
          } catch {
            invalid();
          }
          escape = '';
        } else if (char === '\\') escape = char;
        else if (char === '"') state = 'end';
        else if (char < ' ') invalid();
        else pending += char;
        continue;
      }
      if (state === 'header') {
        header += char;
        if (header.length > 256) invalid();
        if (char !== ':') continue;
        const match = /^\s*(```json\s*)?\{\s*"result"\s*:$/.exec(header);
        if (!match) invalid();
        fenced = !!match[1];
        state = 'value';
        continue;
      }
      if (/[ \r\n\t]/.test(char)) continue;
      if (state === 'end') {
        tail += char;
        if (!(fenced ? '}```' : '}').startsWith(tail)) invalid();
      } else if (char === '{') {
        state = 'entry';
        dictionary.push(char);
      } else if (char === '"') state = 'text';
      else invalid();
    }
    if (!pending) return snapshot;
    // 分段的 Unicode 转义可能只到达了代理对的前半部分。
    const split = /[\uD800-\uDBFF]$/.test(pending)
      ? pending.length - 1
      : pending.length;
    const chunk = pending.slice(0, split);
    pending = pending.slice(split);
    text += chunk;
    return chunk || undefined;
  }

  function finish() {
    if (state !== 'end' || tail !== (fenced ? '}```' : '}') || pending)
      invalid();
    if (dictionary.complete()) return dictionary.finish();
    if (!text.trim()) invalid();
    return text;
  }

  return { push, finish };
}
