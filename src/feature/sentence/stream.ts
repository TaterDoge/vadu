import { createSentenceBuilder, parseSentence, sentenceRows } from './analysis';

// 只扫描新到的字符。每行独立解码一次，完整响应到齐前也能展示主干。
export function createSentenceParser(text: string) {
  const builder = createSentenceBuilder(text);
  let output = '';
  let quoted = false;
  let escaped = false;
  let depth = 0;
  let start = 0;
  let end = 0;
  let broken = false;
  let count = 0;

  function push(delta: string) {
    if (output.length + delta.length > 65536) throw new Error('句法标注过长。');
    const offset = output.length;
    output += delta;
    if (broken) return;
    for (let i = offset; i < output.length; i++) {
      const char = output[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') quoted = false;
      } else if (char === '"') quoted = true;
      else if (char === '[') {
        if (++depth === 2) start = i;
      } else if (char === ']' && --depth === 1) {
        // 只预览 annotations 数组中连续闭合的行，尾部追加的其他数据不参与预览。
        const separator = output.slice(end, start);
        if (
          !(
            end
              ? /^\s*,\s*$/
              : /^\s*(?:```json\s*)?\{\s*"annotations"\s*:\s*\[\s*$/i
          ).test(separator)
        ) {
          broken = true;
          break;
        }
        end = i + 1;
        let row: unknown;
        try {
          row = JSON.parse(output.slice(start, end));
        } catch {
          broken = true;
          break;
        }
        builder.append(row);
        count++;
      }
    }
    return builder.snapshot();
  }

  function finish() {
    const json = output.trim().replace(/^```json\s*([\s\S]*?)\s*```$/i, '$1');
    let document: unknown;
    try {
      document = JSON.parse(json);
    } catch {
      return builder.finish(true);
    }
    // 正常流直接复用已定位的标注。非数组元素会打断预览，收尾时逐条校验其余行。
    const rows = sentenceRows(document);
    if (broken || count !== rows.length) return parseSentence(text, document);
    return builder.finish();
  }
  return { push, finish };
}
