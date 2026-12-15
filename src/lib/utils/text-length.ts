export function exceedsCodePointLimit(text: string, limit: number): boolean {
  if (text.length <= limit) return false;
  if (text.length > limit * 2) return true;

  // 仅在 UTF-16 长度无法直接判定时逐个读取码点。
  let count = 0;
  for (const _ of text) {
    if (++count > limit) return true;
  }
  return false;
}
