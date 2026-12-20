import type { AnimatedNode, Bounds, CanvasRenderingContext2D } from 'nsh';

import { alpha, colors } from '@/lib/ui/theme';

import type { SentenceSpan } from '../feature/sentence/analysis';
import { labelWidth, main } from './sentence-layout';

export const strokeDuration = 160;
const maxDelay = 160;
export const markDuration = maxDelay + strokeDuration;

type Measured = { span: SentenceSpan; boxes: Bounds[] };

// 主句先画，随后按阅读顺序展开从句。长句压缩间隔，避免逐词等待。
export function markSequence(
  items: Measured[],
  drawn: ReadonlySet<string> = new Set(),
) {
  const ordered = items
    .filter(
      ({ span }) =>
        span.form ||
        span.type === 'connector' ||
        span.type === 'adverbial' ||
        (['subject', 'predicate', 'object'].includes(span.type) &&
          !items.some(
            ({ span: parent }) =>
              parent.id === span.parentId &&
              parent.type === span.type &&
              !parent.form,
          )),
    )
    .sort(
      (a, b) =>
        Number(main(b.span)) - Number(main(a.span)) ||
        a.span.start - b.span.start,
    );
  // 前一批在时钟归零时已经处于终态，缩放和断句也不会重播。
  const fresh = ordered.filter(({ span }) => !drawn.has(span.id));
  const step = Math.min(40, maxDelay / Math.max(1, fresh.length - 1));
  let index = 0;
  return ordered.map((item) => ({
    ...item,
    start: drawn.has(item.span.id) ? -strokeDuration : index++ * step,
  }));
}

export function drawMarks(
  ctx: CanvasRenderingContext2D,
  marks: ReturnType<typeof markSequence>,
  clock: AnimatedNode,
) {
  for (const { span, boxes, start } of marks) {
    const progress = (from: number, to: number, end = 1) =>
      clock.interpolate({
        inputRange: [start + from, start + to],
        outputRange: [0, end],
      });
    if (span.form) {
      const { origin, size } = boxes[0];
      ctx.save();
      ctx.globalAlpha = clock.interpolate({
        inputRange: [start, start + strokeDuration],
        outputRange: [1, 0],
      });
      ctx.fillStyle = colors.card;
      ctx.fillRect(origin.x, origin.y, labelWidth(span), size.height);
      ctx.restore();
      continue;
    }
    const total = boxes.reduce((sum, box) => sum + box.size.width, 0);
    if (!total) continue;
    let offset = 0;
    for (const { origin, size } of boxes) {
      const x = origin.x;
      const center = origin.y + size.height / 2;
      const w = size.width;
      if (w <= 0) continue;
      ctx.save();
      ctx.lineCap = 'round';
      if (span.type === 'connector') {
        ctx.strokeStyle = colors.success;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(
          x + w / 2,
          center,
          w / 2 + 2,
          11,
          -0.04,
          0,
          progress(0, strokeDuration, Math.PI * 2),
        );
        ctx.stroke();
      } else {
        // 跨行片段按各行实际宽度连续绘制，避免每行同时起笔。
        const y = center + 10;
        ctx.beginPath();
        ctx.rect(
          x,
          y - 3,
          progress(
            (strokeDuration * offset) / total,
            (strokeDuration * (offset + w)) / total,
            w,
          ),
          8,
        );
        ctx.clip();
        ctx.strokeStyle = alpha(
          span.type === 'predicate' ? colors.info : colors.foreground,
          main(span) ? 0.82 : 0.48,
        );
        ctx.lineWidth = main(span) ? 1.5 : 1.15;
        ctx.beginPath();
        ctx.moveTo(x, y);
        if (span.type === 'predicate') {
          for (let i = 0; i < w; i += 3)
            ctx.quadraticCurveTo(
              x + i + 1.5,
              y + (i % 6 ? -2.6 : 2.6),
              x + i + 3,
              y,
            );
        } else {
          if (span.type === 'adverbial') ctx.setLineDash([6, 4]);
          ctx.quadraticCurveTo(x + w / 2, y + 1.5, x + w, y);
          if (span.type === 'object') {
            ctx.moveTo(x, y + 2.6);
            ctx.quadraticCurveTo(x + w / 2, y + 4, x + w, y + 2.6);
          }
        }
        ctx.stroke();
      }
      ctx.restore();
      if (span.passive && offset === 0 && w >= 22) {
        ctx.save();
        ctx.globalAlpha = progress(110, strokeDuration);
        ctx.font = '10px sans-serif';
        ctx.textBaseline = 'top';
        ctx.fillStyle = colors.info;
        ctx.fillText('被动', x, center + 13);
        ctx.restore();
      }
      offset += w;
    }
  }
}
