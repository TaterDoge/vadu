import { type Point, signal } from 'nsh';
import type { Display } from 'nsh/desktop';
import type { ScreenRegion } from 'vadu-ocr';

type RegionRect = { x: number; y: number; width: number; height: number };
type SelectionMode = 'mouse' | 'pan';
export type SelectionResult = {
  region: ScreenRegion;
  display: Display;
  point: Point;
};

export function displayRect(display: Display): RegionRect {
  return {
    x: display.bounds.origin.x,
    y: display.bounds.origin.y,
    width: display.bounds.size.width,
    height: display.bounds.size.height,
  };
}

export function selectionRegion(origin: Point, current: Point): RegionRect {
  return {
    x: Math.min(origin.x, current.x),
    y: Math.min(origin.y, current.y),
    width: Math.abs(current.x - origin.x),
    height: Math.abs(current.y - origin.y),
  };
}

export function intersectRegion(
  a: RegionRect,
  b: RegionRect,
): RegionRect | null {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function createSelection() {
  const drag = signal<{
    origin: Point;
    current: Point;
    mode: SelectionMode;
  } | null>(null);
  let done = false;
  let layoutChanged = false;
  let resolve!: (result: SelectionResult | null) => void;
  const result = new Promise<SelectionResult | null>((finish) => {
    resolve = finish;
  });

  function finish(selection: SelectionResult | null) {
    if (done) return;
    done = true;
    drag.set(null);
    resolve(selection);
  }

  function screenPoint(display: Display, point: Point): Point {
    const { x, y } = display.bounds.origin;
    return { x: x + point.x, y: y + point.y };
  }

  return {
    result,
    done: () => done,
    cancel: () => finish(null),
    invalidateLayout() {
      if (done) return;
      layoutChanged = true;
      finish(null);
    },
    layoutChanged: () => layoutChanged,
    start(display: Display, point: Point, mode: SelectionMode) {
      if (done || drag()?.mode === mode) return;
      const origin = screenPoint(display, point);
      drag.set({ origin, current: origin, mode });
    },
    update(display: Display, point: Point) {
      const current = drag();
      if (current)
        drag.set({ ...current, current: screenPoint(display, point) });
    },
    complete(display: Display, point: Point, mode?: SelectionMode) {
      const current = drag();
      if (!current || (mode && mode !== current.mode)) return;
      const region = selectionRegion(
        current.origin,
        screenPoint(display, point),
      );
      finish(
        region.width >= 1 && region.height >= 1
          ? { region, display, point }
          : null,
      );
    },
    localRegion(display: Display) {
      const current = drag();
      return (
        current &&
        intersectRegion(
          selectionRegion(current.origin, current.current),
          displayRect(display),
        )
      );
    },
  };
}
