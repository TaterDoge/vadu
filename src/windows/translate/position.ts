type Rect = {
  origin: { x: number; y: number };
  size: { width: number; height: number };
};

type Screen = {
  bounds: Rect;
  visibleBounds: Rect;
};

function screenAt(at: Rect['origin'], screens: readonly Screen[]) {
  return screens.find(
    ({ bounds: { origin, size } }) =>
      at.x >= origin.x &&
      at.x < origin.x + size.width &&
      at.y >= origin.y &&
      at.y < origin.y + size.height,
  );
}

/** 把窗口左上角放到指针处，并收进所在屏幕的可用区域。 */
export function atPointer(
  at: Rect['origin'],
  size: Rect['size'],
  screens: readonly Screen[],
) {
  return fit(at, size, screenAt(at, screens) ?? screens[0]);
}

/** 在松手位置旁边留出间隔，避免图标出现时直接触发悬停。 */
export function atSelection(
  pointer: Rect['origin'],
  size: Rect['size'],
  screens: readonly Screen[],
) {
  const gap = 8;
  const screen = screenAt(pointer, screens) ?? screens[0];
  const area = screen?.visibleBounds;
  const right = pointer.x + gap;
  const below = pointer.y + gap;
  return fit(
    {
      x:
        area && right + size.width > area.origin.x + area.size.width
          ? pointer.x - size.width - gap
          : right,
      y:
        area && below + size.height > area.origin.y + area.size.height
          ? pointer.y - size.height - gap
          : below,
    },
    size,
    screen,
  );
}

function fit(at: Rect['origin'], size: Rect['size'], screen?: Screen) {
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
