import { lineIconMarkup } from 'kubai-icons/runtime';
import { Canvas, computed, Image, Path2D, type ViewStyle } from 'nsh';

import {
  contrastRatio,
  css,
  mix,
  parseColor,
  resolveColour,
} from '@/lib/ui/relative-color';
import { colors, feedback, isDark } from '@/lib/ui/theme';

import { iconSpec, type KubaiIconName } from './constants';
import { type KubaiPose, type StaticPose, useKubaiPose } from './motion';

export type KubaiIconProps = {
  name: KubaiIconName;
  /** 固定在初始帧或结束帧，省略时响应悬停和键盘焦点。 */
  pose?: StaticPose;
  disabled?: boolean;
  size?: number;
  /** 静态朝向，独立于图层动画。 */
  rotateDeg?: number;
  primary?: string;
  secondary?: string;
  /** 自动生成次色时使用的底色，例如选中行的 colors.accent。 */
  background?: string;
  /** 在 `<Text>` 中与文字对齐的位置。 */
  verticalAlign?: ViewStyle['verticalAlign'];
};

// 这些图标靠次色轮廓表达操作，其余图标保留较浅的装饰色。
function secondaryInk(props: KubaiIconProps, primary: string, dark: boolean) {
  const background = props.background ?? colors.background;
  const weight = dark ? 0.42 : 0.36;
  const base = mix(background, primary, weight);
  if (
    !['rotate-cw', 'rotate-ccw', 'sync', 'settings'].includes(props.name) ||
    contrastRatio(base, background) >= 3
  )
    return base;
  if (contrastRatio(primary, background) <= 3) return primary;
  let low = weight,
    high = 1;
  for (let i = 0; i < 7; i++) {
    const mid = (low + high) / 2;
    if (contrastRatio(mix(background, primary, mid), background) < 3) low = mid;
    else high = mid;
  }
  return mix(background, primary, high);
}

export function iconColors(props: KubaiIconProps, dark: boolean) {
  // 替换控件表面的主题不再整体降透明度。禁用色可能半透明，不参与双色混合。
  if (props.disabled && feedback.disabled.replaceFace) {
    const ink = resolveColour(feedback.disabled.ink, {});
    const primary = css(ink);
    // 清除图标的叉号叠在实心圆上，同色会让叉号消失。
    const secondary =
      props.name === 'circle-x'
        ? css({ ...ink, a: (ink.a ?? 1) * feedback.disabled.contentOpacity })
        : primary;
    return { primary, secondary };
  }
  const primary = props.primary ?? colors[iconSpec(props.name).hue];
  const secondary = props.secondary ?? secondaryInk(props, primary, dark);
  return {
    primary: css(parseColor(primary)),
    secondary: css(parseColor(secondary)),
  };
}

function iconMarkup(name: KubaiIconName) {
  const icon = iconSpec(name).data;
  return icon.style === 'line'
    ? lineIconMarkup(icon, { strokeWidth: 1.75, variant: 'line-duo' })
    : icon.markup;
}

function coloredIcon(props: KubaiIconProps, dark: boolean) {
  const icon = iconSpec(props.name).data;
  const markup = iconMarkup(props.name);
  const { primary, secondary } = iconColors(props, dark);
  // NSH 的 SVG 渲染器不解析 Kubai 的 CSS 变量。只改带次色标记的属性，保留蒙版中的黑白色。
  const body = markup
    .replace(/var\(--kl-(?:light|fill),[^"]+\)/g, secondary)
    .replaceAll('__K__', 'ki')
    .replace(
      /(fill|stroke)="#000" style="\1:var\(--kd-b,[^"]+"/g,
      `$1="${secondary}"`,
    )
    .replaceAll('var(--ki-b, currentColor)', 'currentColor')
    .replaceAll('currentColor', primary);
  return { ...icon, markup: body };
}

export function kubaiIconSource(props: KubaiIconProps, dark: boolean) {
  const icon = coloredIcon(props, dark);
  const size = props.size ?? 20;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${icon.viewBox}">${icon.markup}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** 将 SVG 的归一化描边进度换算为画布上的折线或圆弧长度。 */
function strokeLength(d: string) {
  const arc =
    /^M([\d.]+) ([\d.]+)A([\d.]+) \3 0 ([01]) [01] ([\d.]+) ([\d.]+)$/.exec(d);
  if (arc) {
    const radius = Number(arc[3]);
    const chord = Math.hypot(
      Number(arc[5]) - Number(arc[1]),
      Number(arc[6]) - Number(arc[2]),
    );
    const angle = 2 * Math.asin(Math.min(1, chord / (2 * radius)));
    return radius * (arc[4] === '1' ? 2 * Math.PI - angle : angle);
  }
  if (!/^M[-\d.]+ [-\d.]+(?:L[-\d.]+ [-\d.]+|[HV][-\d.]+)+$/.test(d)) return 0;
  let length = 0;
  let x = 0;
  let y = 0;
  for (const [, command, px, py] of d.matchAll(
    /([MLHV])([-\d.]+)(?: ([-\d.]+))?/g,
  )) {
    const nextX = command === 'V' ? x : Number(px);
    const nextY = command === 'H' ? y : Number(py ?? px);
    if (command !== 'M') length += Math.hypot(nextX - x, nextY - y);
    x = nextX;
    y = nextY;
  }
  return length;
}

export function toolbarPaths(markup: string) {
  const start = markup.indexOf('<g data-l="all">');
  if (start < 0) return [];
  const visible = markup.slice(start);
  // 蒙版中的路径只用于擦除前一层的交叠区域，不作为可见图层重复绘制。
  const clips = new Map<string, string>();
  for (const [, id, d] of markup.matchAll(
    /<clipPath id="([^"]+)"[^>]*><path d="([^"]+)"\/><\/clipPath>/g,
  )) {
    if (id && d) clips.set(id, d);
  }
  const gaps = new Map<string, number>();
  for (const [, mask, layer, width] of markup.matchAll(
    /<mask id="__K__-g(\d+)"[^>]*><rect[^>]*\/><g data-l="(a?\d+)"[^>]*><path [^>]*stroke-width="([\d.]+)"/g,
  )) {
    if (layer && visible.includes(`mask="url(#__K__-g${mask})"`))
      gaps.set(layer, Number(width));
  }
  return Array.from(
    visible.matchAll(
      /<g data-l="([\w-]+)"( transform="[^"]+" opacity="0")?>(?:<g clip-path="url\(#([^)]+)\)">)?<path d="([^"]+)"([^>]*)\/>/g,
    ),
    ([, layer, hidden, clip, d, attrs]) => ({
      hidden: !!hidden,
      clip: clip ? clips.get(clip) : undefined,
      layer,
      d,
      gap: gaps.get(layer) ?? 0,
      length: strokeLength(d),
      stroke: Number(/stroke-width="([^"]+)"/.exec(attrs)?.[1] ?? 0),
      whiteStroke: attrs.includes('stroke="#fff"'),
      secondary: attrs.includes('--kd-b'),
    }),
  );
}

type GlyphProps = KubaiIconProps & { active: () => boolean };

// 无法完整解析的图标保留原始 SVG，避免只画出部分图层。
export function motionPaths(name: KubaiIconName) {
  const { data } = iconSpec(name);
  if (data.style === 'line' && data.line?.fx)
    return toolbarPaths(iconMarkup(name));
  if (data.style !== 'duotone' || !data.moves) return [];

  const layers = data.markup.slice(data.markup.indexOf('<g data-l="all">'));
  // sidebar 的 a0 是裁剪辅助层，画布直接用固定外框裁剪滑动面板。
  const visible =
    name === 'sidebar' ? layers.split('<g data-l="a0">')[0]! : layers;
  const paths = toolbarPaths(data.markup).filter(
    (path) => name !== 'sidebar' || path.layer !== 'a0',
  );
  if (paths.length !== visible.match(/<path /g)?.length) return [];
  for (const [layer, move] of Object.entries(data.moves)) {
    if (layer === 'all') continue;
    const path = paths.find((path) => path.layer === layer);
    if (!path || ('w' in move && !path.length)) return [];
  }
  return paths;
}

function MotionIcon(
  props: GlyphProps & { paths: ReturnType<typeof motionPaths> },
) {
  const paths = computed(() =>
    props.paths.map((path) => ({
      ...path,
      shape: new Path2D(path.d),
      clipShape: path.clip ? new Path2D(path.clip) : undefined,
    })),
  );
  const pose = useKubaiPose(
    () => props.name,
    () => !props.disabled && props.active(),
    () => props.pose,
  );
  const palette = computed(() => iconColors(props, isDark()));
  return (
    <Canvas
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        pointerEvents: 'none',
        rotate: `${props.rotateDeg ?? 0}deg`,
        verticalAlign: props.verticalAlign,
        width: props.size ?? 20,
        height: props.size ?? 20,
      }}
      draw={(cx, { width }) => {
        const enlarged =
          props.name === 'pin' ||
          props.name === 'minimize' ||
          props.name === 'scan-text';
        const side = iconSpec(props.name).data.style === 'line' ? 24 : 16;
        const center = side / 2;
        const scale = (width / side) * (enlarged ? 1.083 : 1);
        cx.translate(width / 2, width / 2);
        cx.scale(scale, scale);
        cx.lineJoin = 'round';
        cx.lineCap = 'round';
        function transform(pose?: KubaiPose) {
          if (!pose) return;
          cx.translate(
            pose.x + pose.originX - center,
            pose.y + pose.originY - center,
          );
          cx.rotate(pose.radians);
          cx.scale(pose.scaleX, pose.scaleY);
          cx.translate(center - pose.originX, center - pose.originY);
        }
        const layers = pose();
        transform(layers.all);
        if (props.name === 'sidebar') {
          cx.translate(-center, -center);
          cx.clip(paths()[0]!.shape);
          cx.translate(center, center);
        }
        for (const path of paths()) {
          const layer = layers[path.layer];
          if (path.hidden && !layer) continue;
          const progress = layer?.progress ?? 1;
          if (progress < 0.01) continue;
          cx.save();
          transform(layer);
          cx.globalAlpha = (layers.all?.opacity ?? 1) * (layer?.opacity ?? 1);
          cx.translate(-center, -center);
          if (path.clipShape) cx.clip(path.clipShape);
          const ink = path.secondary ? palette().secondary : palette().primary;
          // 蒙版与可见描边共用进度，避免提前擦掉尚未画到的部分。
          if (path.stroke && progress < 1 && path.length)
            cx.setLineDash([progress * path.length, 2 * path.length]);
          if (path.gap) {
            cx.globalCompositeOperation = 'destination-out';
            cx.lineWidth = path.gap;
            if (!path.stroke) cx.fill(path.shape);
            cx.stroke(path.shape);
            cx.globalCompositeOperation = 'source-over';
          }
          if (path.stroke) {
            cx.lineWidth = path.stroke;
            cx.strokeStyle = path.whiteStroke ? '#fff' : ink;
            cx.stroke(path.shape);
          } else {
            cx.fillStyle = ink;
            cx.fill(path.shape);
          }
          cx.restore();
        }
      }}
    />
  );
}

export function Glyph(props: GlyphProps) {
  const paths = computed(() => motionPaths(props.name));
  return (
    <If
      when={paths().length > 0}
      else={
        <Image
          src={kubaiIconSource(props, isDark())}
          fadeDuration={0}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            pointerEvents: 'none',
            rotate: `${props.rotateDeg ?? 0}deg`,
            verticalAlign: props.verticalAlign,
            width: props.size ?? 20,
            height: props.size ?? 20,
          }}
        />
      }
    >
      <MotionIcon {...props} paths={paths()} />
    </If>
  );
}
