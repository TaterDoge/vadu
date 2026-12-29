import { platform, type Point } from 'nsh';
import { displays, type WindowRef } from 'nsh/desktop';
import { Pointer } from 'vadu-pointer';

// GTK 4 忽略坐标。新窗口要等 X11 窗口管理器登记，重试期间只使用原始锚点。
const pending = new Map<boolean, ReturnType<typeof setTimeout>>();

export function placeOnX11(window: WindowRef, icon: boolean, origin: Point) {
  if (platform.os !== 'linux') return;
  clearTimeout(pending.get(icon));
  const scale = displays()[0]?.scaleFactor ?? 1;
  const x = Math.round(origin.x * scale);
  const y = Math.round(origin.y * scale);
  function move(attempt: number) {
    pending.delete(icon);
    if (window.state()?.visible && Pointer.moveX11Panel(icon, x, y)) return;
    if (attempt < 8)
      pending.set(
        icon,
        setTimeout(() => move(attempt + 1), 32),
      );
  }
  move(0);
}
