import { animate } from 'kubai-icons/runtime';
import { computed, effect, reduceMotion, signal } from 'nsh';

import { iconSpec, type KubaiIconName } from './constants';

const rest = {
  x: 0,
  y: 0,
  radians: 0,
  scaleX: 1,
  scaleY: 1,
  progress: 1,
  opacity: 1,
  originX: 8,
  originY: 8,
};
export type KubaiPose = typeof rest;
type Layers = Partial<Record<string, KubaiPose>>;

/** Kubai 通过 DOM 属性逐层写入姿态，保留原生时序，交给 Canvas 绘制。 */
export function createKubaiMotion(
  name: KubaiIconName,
  draw: (pose: KubaiPose, layer: string) => void,
) {
  const { data } = iconSpec(name);
  // Line 运行时在根节点记录配色变体，并读取图层的可选 SVG 属性。
  const attributes = new Map<string, string>();
  const target = {
    querySelector: () => null,
    setAttribute: (key: string, value: string) => attributes.set(key, value),
    getAttribute: (key: string) => attributes.get(key) ?? null,
    querySelectorAll(selector: string) {
      const layer = /^\[data-l="([^"]+)"\]$/.exec(selector)?.[1];
      if (!layer || !(data.moves?.[layer] || data.line?.fx)) return [];
      let pose = rest;
      return [
        {
          getAttribute: () => null,
          removeAttribute: () => {},
          setAttribute(attribute: string, value: string) {
            if (attribute === 'transform') {
              // Kubai 围绕各层指定的原点依次平移、旋转和缩放。
              const [x, y, angle, scaleX, scaleY, backX = -8, backY = -8] =
                value.match(/-?[\d.]+/g)?.map(Number) ?? [];
              if (x === undefined || y === undefined || angle === undefined)
                return;
              pose = {
                ...pose,
                x: x + backX,
                y: y + backY,
                originX: -backX,
                originY: -backY,
                radians: (angle * Math.PI) / 180,
                scaleX: scaleX ?? 1,
                scaleY: scaleY ?? 1,
              };
            } else if (attribute === 'opacity') {
              pose = { ...pose, opacity: Number(value) };
            } else if (attribute === 'stroke-dasharray') {
              pose = { ...pose, progress: Number.parseFloat(value) };
            } else return;
            draw(pose, layer);
          },
        },
      ];
    },
  };
  return animate(target as unknown as Parameters<typeof animate>[0], data, {
    variant: 'line-duo',
  });
}

export type StaticPose = 'rest' | 'end';

export function staticKubaiLayers(name: KubaiIconName, pose: StaticPose) {
  const layers: Layers = {};
  if (pose === 'rest') return layers;
  // 让 Kubai 同步计算终帧，首屏即可显示原本隐藏的图层。
  const controller = createKubaiMotion(name, (value, layer) => {
    layers[layer] = value;
  });
  controller.hover(true, true);
  controller.destroy();
  return layers;
}

export function useKubaiPose(
  name: () => KubaiIconName,
  active: () => boolean,
  pose?: () => StaticPose | undefined,
) {
  // 图标或系统动效偏好变化时使用全新的帧，旧控制器无需写回复位值。
  const state = computed(() => {
    const current = name();
    const fixed = pose?.() ?? (reduceMotion() ? 'rest' : undefined);
    return {
      name: current,
      fixed,
      layers: signal<Layers>(fixed ? staticKubaiLayers(current, fixed) : {}),
    };
  });
  effect(() => {
    const { name: current, fixed, layers } = state();
    if (fixed) return;
    let pending = false;
    let disposed = false;
    let frame: Layers = {};
    const controller = createKubaiMotion(current, (pose, layer) => {
      frame = { ...frame, [layer]: pose };
      // 同一帧的多次属性更新合并提交，包括 hover 同步触发的首帧。
      if (pending) return;
      pending = true;
      queueMicrotask(() => {
        pending = false;
        if (!disposed) layers.set(frame);
      });
    });
    effect(() => controller.hover(active()));
    return () => {
      disposed = true;
      controller.destroy();
    };
  });
  return () => state().layers();
}
