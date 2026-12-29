/**
 * 独立实现。交互参考 https://winc.si/zh-cn/ 和
 * https://github.com/DhvanilPatel/swarm-cursors/tree/main/swarm-rebuild
 * 上游未提供复用许可。这里直接遮罩 DOM 节点，不复制扩展或站点脚本。
 */
export interface SwarmOptions {
  /** 找不到区块时直接在根元素上播放。 */
  sections?: string;
  /** 跨挂载保留已开始播放的 data-section 名称。 */
  playedSections?: Set<string>;
  targets?: string;
  /** 匹配的区块自动播放，其余等待首次滚动。 */
  intro?: string;
  /** 可选开场图标 URL，时长以毫秒计。 */
  orbit?: { logo: string; duration?: number };
  cursors?: number;
  colors?: readonly string[];
  names?: readonly string[];
  speed?: number;
  rootMargin?: string;
  scrollRoot?: HTMLElement;
  allowTouch?: boolean;
}
export interface SwarmController {
  finish: (section?: HTMLElement) => void;
  destroy: () => void;
}
const colors = ['#1964ff', '#e64c33', '#008967', '#8b45db', '#b67500'];
const paths = {
  arrow: 'M3 2L17 9L10 11L7 18Z',
  crosshair: 'M10 1V19M1 10H19M6 6H14V14H6Z',
  text: 'M5 2Q10 2 10 5Q10 2 15 2M10 5V15M5 18Q10 18 10 15Q10 18 15 18M7 10H13',
  pen: 'M1 19L5 8L12 5L15 8L12 15ZM1 19L8 12M11 4L14 1L19 6L16 9Z',
};
function add(parent: HTMLElement, name: string) {
  const node = document.createElement('div');
  node.className = 'rv-' + name;
  parent.append(node);
  return node;
}
function cursor(parent: HTMLElement, color: string) {
  const hand = add(parent, 'hand');
  hand.style.setProperty('--hand', color);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.append(path);
  hand.append(svg);
  const tag = add(hand, 'tag');
  return (
    x: number,
    y: number,
    tool: keyof typeof paths,
    label: string,
    fixed = false,
  ) => {
    if (fixed) hand.style.position = 'fixed';
    hand.style.transform = `translate3d(${x}px,${y}px,0)`;
    if (hand.dataset.tool !== tool) {
      hand.dataset.tool = tool;
      path.setAttribute('d', paths[tool]);
    }
    hand.toggleAttribute('data-below', tool === 'pen' && y < 28);
    if (tag.textContent !== label) tag.textContent = label;
  };
}
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => n * n * (3 - 2 * n);
const defaults =
  '[data-frame],[data-type],h1,h2,h3,h4,h5,h6,p,li,summary,hr,img,video,button,a';
function clear(node: HTMLElement) {
  delete node.dataset.rvPending;
  delete node.dataset.rvActive;
  node.style.removeProperty('--rv-scale');
  node.style.removeProperty('--rv-mask');
}
// 以实际换行位置逐行揭开文本，保留原始文字、选区和事件目标。
function rows(node: HTMLElement, box: DOMRect) {
  const range = document.createRange();
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const lines: {
    left: number;
    right: number;
    center: number;
    stops: number[];
  }[] = [];
  while (walker.nextNode()) {
    range.selectNodeContents(walker.currentNode);
    for (const rect of range.getClientRects()) {
      if (!rect.width || !rect.height) continue;
      const center = rect.top - box.top + rect.height / 2;
      const prev = lines.at(-1);
      const left = rect.left - box.left,
        right = rect.right - box.left;
      if (!prev || center - prev.center > rect.height * 0.6)
        lines.push({ left, right, center, stops: [] });
      else {
        prev.left = Math.min(left, prev.left);
        prev.right = Math.max(right, prev.right);
      }
    }
  }
  if (!lines.length)
    lines.push({
      left: 0,
      right: box.width,
      center: box.height / 2,
      stops: [],
    });
  // 短文本按真实字形边界输入，长段落限制测量成本。
  if ((node.textContent?.length ?? 0) <= 140) {
    walker.currentNode = node;
    while (walker.nextNode()) {
      const text = walker.currentNode;
      let offset = 0;
      for (const char of text.textContent ?? '') {
        range.setStart(text, offset);
        offset += char.length;
        range.setEnd(text, offset);
        const rect = range.getBoundingClientRect();
        if (rect.width)
          lines
            .find(
              (line) =>
                Math.abs(line.center - (rect.top - box.top + rect.height / 2)) <
                rect.height * 0.55,
            )
            ?.stops.push(rect.right - box.left);
      }
    }
  }
  return lines.map(({ left, right, center, stops }, i) => ({
    stops,
    left,
    right,
    center,
    top: i ? (center + lines[i - 1].center) / 2 : 0,
    bottom:
      i + 1 < lines.length ? (center + lines[i + 1].center) / 2 : box.height,
  }));
}
type Point = { x: number; y: number };
function orbit(options: SwarmOptions, launch: (points: Point[]) => void) {
  const layer = add(document.body, 'orbit');
  layer.setAttribute('aria-hidden', 'true');
  const logo = document.createElement('img');
  logo.alt = '';
  logo.src = options.orbit!.logo;
  layer.append(logo);
  const palette = options.colors?.length ? options.colors : colors;
  const count = Math.max(1, Math.min(24, Math.floor(options.cursors || 5)));
  const hands = Array.from({ length: count }, (_, i) =>
    cursor(layer, palette[i % palette.length]),
  );
  const start = performance.now();
  const requested = options.orbit?.duration ?? 1420;
  const duration = Number.isFinite(requested) ? Math.max(250, requested) : 1420;
  let id = 0;
  function tick(now: number) {
    const t = clamp(((now - start) * (options.speed ?? 1)) / duration);
    const release = smooth(clamp((t - 0.77) / 0.23));
    logo.style.opacity = String(1 - release);
    logo.style.transform = `scale(${0.85 + 0.15 * smooth(clamp(t * 6)) - release * 0.4})`;
    const points = hands.map((move, i) => {
      const angle = Math.PI * 2 * (i / count + t * 1.08);
      const radius = 76 + Math.sin(angle * 3 + t * 5) * 7 + release * 94;
      const x = innerWidth / 2 + Math.cos(angle) * radius,
        y = innerHeight / 2 + Math.sin(angle) * radius;
      move(x, y, 'arrow', '');
      return { x, y };
    });
    if (t < 1) id = requestAnimationFrame(tick);
    else launch(points);
  }
  id = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(id);
    layer.remove();
  };
}
function animate(
  section: HTMLElement,
  nodes: HTMLElement[],
  options: SwarmOptions,
  done: () => void,
  points?: Point[],
) {
  if (getComputedStyle(section).position === 'static')
    section.dataset.rvRelative = '';
  const origin = section.getBoundingClientRect();
  const palette = options.colors?.length ? options.colors : colors;
  const count = Math.max(
    1,
    Math.min(24, Math.floor(options.cursors || 5), nodes.length),
  );
  const lanes = Array.from({ length: count }, (_, i) => ({
    color: palette[i % palette.length],
    name: options.names?.[i] ?? '',
    free: i * 42,
    x: points
      ? points[i].x - origin.left
      : origin.width * (0.5 + 0.14 * Math.cos(i * 2.4)),
    y: points
      ? points[i].y - origin.top
      : origin.height * 0.46 + Math.sin(i * 2.4) * 42,
  }));
  const originals = new Map<string, Point & { end: number }>();
  const ends = new Map<Element, number>();
  const jobs = nodes.flatMap((node) => {
    const box = node.getBoundingClientRect();
    const { width: w, height: h } = box;
    if (!w || !h) return [];
    const x = box.left - origin.left - section.clientLeft + section.scrollLeft,
      y = box.top - origin.top - section.clientTop + section.scrollTop;
    const kind =
      node.dataset.type ??
      (node.hasAttribute('data-frame')
        ? 'box'
        : node.matches('hr')
          ? 'line'
          : node.matches('img,video')
            ? 'media'
            : 'text');
    const border = kind === 'border';
    const repeat = node.dataset.repeat;
    const source = repeat ? originals.get(repeat) : undefined;
    const text = kind === 'text',
      line = kind === 'line';
    const lines = text ? rows(node, box) : [];
    const scale = text ? clamp(Number(node.dataset.scale) || 1) : 1;
    const parent = node.parentElement?.closest(options.targets ?? defaults);
    const ready = parent ? (ends.get(parent) ?? 0) : 0;
    const lane = lanes.reduce((a, b) => (a.free <= b.free ? a : b));
    const delay = Number(node.dataset.delay);
    const fromX = lane.x,
      fromY = lane.y;
    const toX = source?.x ?? x + (lines[0]?.left ?? 0) * scale;
    const toY =
      source?.y ?? y + ((1 - scale) * h) / 2 + (lines[0]?.center ?? 0) * scale;
    // 长距离移笔和大幅绘制需要更多帧，限制最长耗时以免后续内容等待过久。
    const travel = Math.hypot(toX - fromX, toY - fromY);
    const approach = Math.min(640, 280 + travel * 0.45);
    // 父框完成前可以先移笔，落笔时父框和复制源必须已显示。
    const start = Math.max(
      lane.free,
      Math.max(ready, source?.end ?? 0) - approach,
      Number.isFinite(delay) ? delay : 0,
    );
    const drawStart = start + approach;
    const distance = source
      ? Math.hypot(x - source.x, y - source.y)
      : border
        ? 2 * (w + h)
        : Math.hypot(w, h);
    const duration = text
      ? Math.min(1080, 470 + (node.textContent?.length ?? 0) * 15)
      : Math.min(1150, 480 + distance * 0.65);
    const end = drawStart + duration + (scale < 1 ? 460 : 0);
    lane.free = end;
    // 下一次移笔从当前工具实际收笔的位置开始。
    const last = scale === 1 ? lines.at(-1) : undefined;
    lane.x = source || border ? x : x + (last?.right ?? w);
    lane.y = source || border ? y : y + (last?.center ?? h);
    ends.set(node, end);
    if (repeat && !source) originals.set(repeat, { x, y, end });
    return [
      {
        node,
        x,
        y,
        w,
        h,
        source,
        border,
        scale,
        text,
        line,
        lines,
        lane,
        start,
        drawStart,
        duration,
        toX,
        toY,
        end,
        fromX,
        fromY,
      },
    ];
  });
  const layer = add(section, 'layer');
  layer.setAttribute('aria-hidden', 'true');
  const hands = add(layer, 'hands');
  const active = lanes.filter((lane) => jobs.some((job) => job.lane === lane));
  // 让收笔位置较高的约三分之一光标向上离场，减少穿过正文的距离。
  const upward = new Set(
    [...active]
      .sort((a, b) => a.y - b.y)
      .slice(0, Math.round(active.length / 3)),
  );
  const pens = active.map((lane) => {
    const frame = add(layer, 'frame'),
      vertical = add(layer, 'guide'),
      horizontal = add(layer, 'guide across');
    for (let i = 0; i < 4; i++) frame.append(document.createElement('i'));
    const size = add(frame, 'size');
    const edge = add(layer, 'edge');
    const move = cursor(hands, lane.color);
    const queue = jobs.filter((job) => job.lane === lane);
    let exit: (Point & { target: Point }) | undefined;
    let index = 0;
    return (time: number) => {
      while (index < queue.length && time >= queue[index].end)
        clear(queue[index++].node);
      const job = queue[index];
      const drawing = job && time >= job.drawStart;
      edge.hidden = !drawing || !job.border;
      frame.hidden = !drawing || job.border;
      vertical.hidden = horizontal.hidden =
        !drawing || job.text || job.line || job.border;
      if (!job) {
        const t = smooth(clamp((time - lane.free) / 480));
        // 收笔时再读取位置，避免滚动后沿用区块入场时的坐标。
        if (!exit) {
          const fixed = !options.scrollRoot;
          const bounds = fixed ? layer.getBoundingClientRect() : undefined;
          const x = lane.x + (bounds?.left ?? 0);
          const y = lane.y + (bounds?.top ?? 0);
          const width = fixed ? window.innerWidth : origin.width;
          const target =
            fixed && upward.has(lane) && y < window.innerHeight
              ? { x, y: -40 }
              : { x: x < width / 2 ? -40 : width + 40, y };
          exit = { x, y, target };
        }
        move(
          exit.x + (exit.target.x - exit.x) * t,
          exit.y + (exit.target.y - exit.y) * t,
          'arrow',
          '',
          !options.scrollRoot,
        );
        return t === 1;
      }
      const {
        node,
        x,
        y,
        w,
        h,
        text,
        line,
        start,
        drawStart,
        duration,
        toX,
        toY,
        source,
        border,
        fromX,
        fromY,
        lines,
        scale,
      } = job;
      if (!drawing) {
        const t = smooth(clamp((time - start) / (drawStart - start)));
        move(
          fromX + (toX - fromX) * t,
          fromY + (toY - fromY) * t - Math.sin(t * Math.PI) * 28,
          'arrow',
          '',
        );
        return false;
      }
      const elapsed = time - drawStart;
      const t = clamp(elapsed / duration);
      if (source) {
        const k = smooth(t);
        const left = source.x + (x - source.x) * k,
          top = source.y + (y - source.y) * k;
        Object.assign(frame.style, {
          left: left + 'px',
          top: top + 'px',
          width: w + 'px',
          height: h + 'px',
        });
        frame.removeAttribute('data-line');
        size.textContent = `${Math.round(w)} × ${Math.round(h)}`;
        vertical.style.left = left + 'px';
        horizontal.style.top = top + 'px';
        move(left, top, 'arrow', 'Alt');
        return false;
      }
      if (border) {
        const d = t * 2 * (w + h);
        const px = d < w ? d : d < w + h ? w : Math.max(0, 2 * w + h - d);
        const py =
          d < w ? 0 : d < w + h ? d - w : d < 2 * w + h ? h : 2 * (w + h) - d;
        const angle =
          (Math.atan2(py - h / 2, px - w / 2) + Math.PI * 2.5) % (Math.PI * 2);
        const first = Math.atan2(w, h);
        Object.assign(edge.style, {
          left: x + 'px',
          top: y + 'px',
          width: w + 'px',
          height: h + 'px',
          mask: `conic-gradient(from ${-first}rad,black ${(angle + first) % (Math.PI * 2)}rad,transparent 0)`,
        });
        move(x + px, y + py, 'pen', '');
        return false;
      }
      delete node.dataset.rvPending;
      node.dataset.rvActive = '';
      const zoom =
        scale + (1 - scale) * smooth(clamp((elapsed - duration) / 460));
      const dx = w * (text ? zoom : smooth(t)),
        dy = h * (text ? zoom : line ? 1 : smooth(t));
      const top = y + (text ? (h - dy) / 2 : 0);
      frame.toggleAttribute('data-line', line);
      Object.assign(frame.style, {
        left: x + 'px',
        top: top + 'px',
        width: dx + 'px',
        height: dy + 'px',
      });
      const label = `${Math.round(dx)} × ${Math.round(dy)}`;
      if (size.textContent !== label) size.textContent = label;
      if (text) {
        const progress = t * lines.length;
        const row = Math.min(lines.length - 1, Math.floor(progress));
        const current = lines[row];
        const fraction = progress - row;
        const px = current.stops.length
          ? (current.stops[Math.floor(fraction * current.stops.length) - 1] ??
            current.left)
          : current.left + (current.right - current.left) * fraction;
        const width = fraction === 1 ? w : px;
        node.style.setProperty(
          '--rv-mask',
          `linear-gradient(black 0 0) 0 0/100% ${current.top}px no-repeat,linear-gradient(black 0 0) 0 ${current.top}px/${width}px ${current.bottom - current.top}px no-repeat`,
        );
        if (scale < 1) node.style.setProperty('--rv-scale', String(zoom));
        if (t === 1) move(x + dx, top + dy, 'arrow', lane.name);
        else move(x + px * zoom, top + current.center * zoom, 'text', '');
      } else {
        node.style.setProperty(
          '--rv-mask',
          `linear-gradient(black 0 0) 0 0/${dx}px ${dy}px no-repeat`,
        );
        vertical.style.left = x + dx + 'px';
        horizontal.style.top = y + dy + 'px';
        move(x + dx, y + dy, line ? 'pen' : 'crosshair', lane.name);
      }
      return false;
    };
  });
  let id = 0;
  const start = performance.now();
  function tick(now: number) {
    if (
      pens
        .map((draw) => draw((now - start) * (options.speed ?? 1)))
        .every(Boolean)
    )
      done();
    else id = requestAnimationFrame(tick);
  }
  id = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(id);
    layer.remove();
    delete section.dataset.rvRelative;
  };
}

const mounted = new WeakMap<HTMLElement, SwarmController>();
/** 在 DOM 挂载后调用。对同一个根重复调用会先清理旧实例。 */
export function createSwarmReveal(
  root: HTMLElement,
  options: SwarmOptions = {},
): SwarmController {
  mounted.get(root)?.destroy();
  if (!Number.isFinite(options.speed ?? 1) || (options.speed ?? 1) <= 0)
    throw new RangeError('speed must be positive');
  const motion = matchMedia(
    options.allowTouch
      ? '(prefers-reduced-motion: reduce)'
      : '(prefers-reduced-motion: reduce), (pointer: coarse), (hover: none)',
  );
  if (
    motion.matches ||
    (!options.allowTouch && navigator.maxTouchPoints) ||
    !window.IntersectionObserver ||
    !CSS.supports('mask', 'linear-gradient(black,black)')
  )
    return { finish() {}, destroy() {} };
  const selector = options.sections ?? '[data-section]';
  const sections = Array.from(root.querySelectorAll<HTMLElement>(selector));
  if (!sections.length) sections.push(root);
  const intro = options.intro ?? '[data-intro]';
  const targets = options.targets ?? defaults;
  const scrollRoot = options.scrollRoot;
  // 在修改 DOM 前校验选择器，避免错误配置留下不可见内容。
  root.matches(targets);
  root.matches(intro);
  const controller = new AbortController();
  const events = { signal: controller.signal };
  const initial = new Map<HTMLElement, (points?: Point[]) => void>();
  let cancelOrbit: (() => void) | undefined;
  function launch(points?: Point[]) {
    cancelOrbit?.();
    cancelOrbit = undefined;
    initial.forEach((play) => play(points));
    initial.clear();
    for (const section of pending.keys()) observer.observe(section);
  }
  const pending = new Map<HTMLElement, () => void>();
  const cleanup = new Map<HTMLElement, () => void>();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) pending.get(target as HTMLElement)?.();
      }
    },
    { root: scrollRoot, rootMargin: options.rootMargin },
  );
  function finish(section?: HTMLElement) {
    if (!section) {
      cancelOrbit?.();
      cancelOrbit = undefined;
    }
    if (section) cleanup.get(section)?.();
    else cleanup.forEach((stop) => stop());
  }
  function destroy() {
    if (controller.signal.aborted) return;
    controller.abort();
    observer.disconnect();
    finish();
    mounted.delete(root);
  }
  const api = { finish, destroy };
  mounted.set(root, api);
  const explicit = sections.some((section) => section.matches(intro));
  for (const section of sections) {
    const key = section.dataset.section;
    if (key && options.playedSections?.has(key)) continue;
    const nodes = Array.from(
      section.querySelectorAll<HTMLElement>(targets),
    ).filter((node) => {
      const owner = node.closest(selector);
      return (
        (!owner || owner === section || section === root) &&
        !node.closest('[data-rv-skip]') &&
        // 收起的 details 内部仍可能测出尺寸，不能只靠宽高判断。
        node.checkVisibility?.({ visibilityProperty: true }) !== false
      );
    });
    if (!nodes.length || section.contains(document.activeElement)) continue;
    for (const node of nodes) node.dataset.rvPending = '';
    let stop: (() => void) | undefined;
    function complete() {
      observer.unobserve(section);
      pending.delete(section);
      cleanup.delete(section);
      initial.delete(section);
      stop?.();
      nodes.forEach(clear);
      section.removeEventListener('focusin', complete);
      section.removeEventListener('pointerdown', complete, true);
    }
    cleanup.set(section, complete);
    section.addEventListener('focusin', complete);
    section.addEventListener('pointerdown', complete, true);
    function play(points?: Point[]) {
      observer.unobserve(section);
      pending.delete(section);
      // 销毁时也会清理尚未进入视口的区块，因此只在播放时记录。
      if (key) options.playedSections?.add(key);
      stop = animate(section, nodes, options, complete, points);
    }
    if (explicit ? section.matches(intro) : section === sections[0])
      initial.set(section, play);
    else pending.set(section, play);
  }
  if (
    options.orbit &&
    initial.size &&
    !(scrollRoot?.scrollTop ?? window.scrollY)
  ) {
    cancelOrbit = orbit(options, launch);
    const skip = () => {
      if (cancelOrbit) launch();
    };
    root.addEventListener('pointerdown', skip, {
      ...events,
      capture: true,
      once: true,
    });
    root.addEventListener('focusin', skip, {
      ...events,
      capture: true,
      once: true,
    });
    (scrollRoot ?? window).addEventListener('scroll', skip, {
      ...events,
      once: true,
    });
  } else launch();
  motion.addEventListener('change', destroy, events);
  window.addEventListener(
    'resize',
    () => {
      launch();
      for (const [section, stop] of cleanup) if (!pending.has(section)) stop();
    },
    events,
  );
  return api;
}
