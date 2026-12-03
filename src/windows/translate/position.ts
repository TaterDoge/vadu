type Rect = {
  origin: { x: number; y: number };
  size: { width: number; height: number };
};

type Screen = {
  bounds: Rect;
  visibleBounds: Rect;
};

/** 把窗口左上角放到指针处，并收进所在屏幕的可用区域。 */
export function atPointer(
  at: { x: number; y: number },
  size: { width: number; height: number },
  screens: readonly Screen[],
) {
  const screen =
    screens.find(
      (screen) =>
        at.x >= screen.bounds.origin.x &&
        at.x < screen.bounds.origin.x + screen.bounds.size.width &&
        at.y >= screen.bounds.origin.y &&
        at.y < screen.bounds.origin.y + screen.bounds.size.height,
    ) ?? screens[0];
  if (!screen) return at;
  const area = screen.visibleBounds;
  return {
    x: Math.min(
      Math.max(at.x, area.origin.x),
      Math.max(area.origin.x, area.origin.x + area.size.width - size.width),
    ),
    y: Math.min(
      Math.max(at.y, area.origin.y),
      Math.max(area.origin.y, area.origin.y + area.size.height - size.height),
    ),
  };
}
