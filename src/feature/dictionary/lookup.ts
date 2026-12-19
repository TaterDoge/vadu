import { exceedsCodePointLimit } from '../../lib/utils/text-length';

export type TranslationAction = 'translate' | 'dictionary';

// 短词的语种判断容易出错。只判断字形，不把没有空格的整句当成词。
const latinWords =
  /\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:[-'’]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*/gu;
const latinWord = new RegExp('^' + latinWords.source + '$', 'u');

export function findExampleTerm(sentence: string, word: string, term: string) {
  for (const candidate of [word, term]) {
    if (!candidate) continue;
    if (latinWord.test(candidate)) {
      const key = candidate.toLowerCase().normalize('NFC');
      for (const match of sentence.matchAll(latinWords)) {
        if (match[0].toLowerCase().normalize('NFC') === key) {
          return { start: match.index, end: match.index + match[0].length };
        }
      }
      continue;
    }
    const start = sentence.indexOf(candidate);
    if (start >= 0) return { start, end: start + candidate.length };
  }
}

export function resolveAction(
  text: string,
  automatic: boolean,
): TranslationAction {
  if (!automatic) return 'translate';
  const word = text.trim().normalize('NFC');
  return !exceedsCodePointLimit(word, 64) && latinWord.test(word)
    ? 'dictionary'
    : 'translate';
}
