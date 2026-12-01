export function* speechChunks(text: string, maxLength: number) {
  const trimmed = text.trim();
  for (let start = 0; start < trimmed.length;) {
    const preview = trimmed.slice(start, start + maxLength);
    let length = preview.length;
    if (start + length < trimmed.length) {
      // 先找句尾，再找词间空白，硬切时保留完整的 UTF-16 代理对。
      const sentence = [...preview.matchAll(/[。！？\n]|[.!?](?=\s)/gu)].at(-1);
      const space = preview.search(/\s\S*$/u);
      if (sentence) length = sentence.index + 1;
      else if (space > 0) length = space;
      else if (/[\uD800-\uDBFF]$/.test(preview)) length--;
    }
    const chunk = preview.slice(0, length).trim();
    start += length;
    if (chunk) yield chunk;
  }
}
