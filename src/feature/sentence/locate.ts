export type SentenceRange = { text: string; start: number; end: number };

// 保留原文的 UTF-16 边界。空格数量、弯引号和句中逗号可不同，但不能增删单词。
function tokenize(text: string) {
  const pattern =
    /[\p{Script=Latin}\p{M}\p{N}]+(?:['’\-‑][\p{Script=Latin}\p{M}\p{N}]+)*|[^\s,，]/gu;
  return Array.from(text.matchAll(pattern), (match) => ({
    key: match[0]
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replaceAll('‑', '-')
      .toLowerCase(),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

export function createLocator(text: string) {
  const source = tokenize(text);
  const starts = new Map<string, number[]>();
  source.forEach(({ key }, index) => {
    const positions = starts.get(key) ?? [];
    positions.push(index);
    starts.set(key, positions);
  });

  return function locate(
    quote: string,
    occurrence = 0,
  ): SentenceRange | undefined {
    if (!quote || quote.length > 1200) return;
    const words = tokenize(quote);
    if (!words.length || !/[\p{L}\p{N}]/u.test(quote)) return;
    let count = 0;
    let found: SentenceRange | undefined;
    let exact: SentenceRange | undefined;
    for (const index of starts.get(words[0].key) ?? []) {
      if (
        !words.every(({ key }, offset) => source[index + offset]?.key === key)
      )
        continue;
      const start = source[index].start;
      const end = source[index + words.length - 1].end;
      if (++count === occurrence)
        return { start, end, text: text.slice(start, end) };
      if (occurrence) continue;
      found = { start, end, text: text.slice(start, end) };
      // 先保留唯一的逐字匹配（如句首 He 与句中 he），宽松匹配只能在无歧义时使用。
      if (found.text === quote) {
        if (exact) return;
        exact = found;
      }
    }
    return exact ?? (count === 1 ? found : undefined);
  };
}
