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

/** 以末字符所在屏为准，右侧放不下时翻到左侧。 */
export function atSelection(
  bounds:
    { x: number; y: number; width: number; height: number } | null | undefined,
  pointer: Rect['origin'],
  size: Rect['size'],
  screens: readonly Screen[],
) {
  // 命中区域四周各留 4 点，图形距选区仍为 12 点。
  const gap = 8;
  const center = bounds && {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  };
  const selectionScreen = center && screenAt(center, screens);
  if (bounds && center && (selectionScreen || !screens.length)) {
    const area = selectionScreen?.visibleBounds;
    const right = bounds.x + bounds.width + gap;
    const x =
      area && right + size.width > area.origin.x + area.size.width
        ? bounds.x - size.width - gap
        : right;
    return fit(
      { x, y: center.y - size.height / 2 + 8 },
      size,
      selectionScreen || undefined,
    );
  }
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
