const latinWords =
  /\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:[-'’]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*/gu;
const latinWord = new RegExp('^' + latinWords.source + '$', 'u');

export function isLatinWord(text: string) {
  return latinWord.test(text);
}

export function canAutoLookup(text: string) {
  const content = text.trim();
  return (
    !/[\r\n\u2028\u2029]/u.test(content) &&
    !/^(?:[-+*•]|\d+[.)])\s/u.test(content)
  );
}

export function findExampleTerm(sentence: string, word: string, term: string) {
  for (const candidate of [word, term]) {
    if (!candidate) continue;
    if (isLatinWord(candidate)) {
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
