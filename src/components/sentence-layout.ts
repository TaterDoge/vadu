import type {
  Bounds,
  CanvasRenderingContext2D,
  CanvasSize,
  TextStyle,
} from 'nsh';

import type { EditorDecoration, EditorRange } from '@/components/ui/editor';
import { alpha, colors } from '@/lib/ui/theme';

import {
  roles,
  type SentenceAnalysis,
  type SentenceSpan,
} from '../feature/sentence/analysis';

function roleLabel(span: SentenceSpan) {
  const role = roles[span.type];
  if (span.form !== 'clause') return span.label || role;
  if (!span.label) return role + '从句';
  if (
    span.type === 'adverbial' &&
    !span.label.includes('状语') &&
    /^[\p{Script=Han}]{1,4}$/u.test(span.label) &&
    !span.label.endsWith('从句')
  )
    return span.label + '状语从句';
  return span.label;
}

export function spanTitle(span: SentenceSpan) {
  return [roleLabel(span), span.passive && '被动', span.restored && '省略']
    .filter(Boolean)
    .join(' · ');
}

function labelText(span: SentenceSpan) {
  return roleLabel(span) + (span.restored ? ' ★' : '');
}

export function labelWidth(span: SentenceSpan) {
  return Math.min(
    128,
    10 +
      Array.from(labelText(span)).reduce(
        (sum, char) => sum + (char.charCodeAt(0) < 128 ? 7 : 12),
        0,
      ),
  );
}

export function main(span: SentenceSpan) {
  return (
    !span.parentId &&
    ['subject', 'predicate', 'object', 'complement'].includes(span.type)
  );
}

export function sentenceLayout(analysis: SentenceAnalysis, split: boolean) {
  const spans = [...analysis.annotations].sort(
    (a, b) => a.start - b.start || b.end - a.end,
  );
  let text = analysis.text;
  if (split) {
    const parts = text.split('');
    // 只替换边界空白，使编辑器的 UTF-16 偏移始终对应原文。
    for (const span of spans) {
      if (!span.form) continue;
      const end = span.end + Number(/^[,;:，；：]$/.test(parts[span.end]));
      if (parts[span.start - 1] === ' ') parts[span.start - 1] = '\n';
      if (parts[end] === ' ') parts[end] = '\n';
    }
    text = parts.join('');
  }
  function position(offset: number) {
    if (!split) return { line: 0, column: offset };
    const lines = text.slice(0, offset).split('\n');
    return { line: lines.length - 1, column: lines[lines.length - 1].length };
  }
  const range = (span: Pick<SentenceSpan, 'start' | 'end'>): EditorRange => ({
    start: position(span.start),
    end: position(span.end),
  });
  function at(offset: number) {
    return spans.findLast((item) => item.start <= offset && offset < item.end);
  }
  return { text, spans, range, at };
}

export function sentenceDecorations(
  layout: ReturnType<typeof sentenceLayout>,
  core: boolean,
  nativeLines = true,
) {
  const decorations: EditorDecoration[] = [];
  for (const span of layout.spans) {
    const range = layout.range(span);
    const muted =
      core &&
      !main(span) &&
      !layout.spans.some(
        (parent) => parent.id === span.parentId && !parent.form && main(parent),
      );
    const style: TextStyle = {};
    if (main(span)) {
      style.color = colors.foreground;
    } else if (span.form || span.type === 'adverbial') {
      style.color = colors.mutedForeground;
    }
    if (span.type === 'predicate') style.color = colors.info;
    if (span.type === 'connector') {
      style.color = colors.success;
    }
    if (nativeLines && ['subject', 'predicate', 'object'].includes(span.type)) {
      style.textDecorationLine = 'underline';
      style.textDecorationStyle =
        span.type === 'predicate'
          ? 'wavy'
          : span.type === 'object'
            ? 'double'
            : 'solid';
      style.textDecorationColor = alpha(
        span.type === 'predicate' ? colors.info : colors.foreground,
        0.55,
      );
    }
    if (muted) {
      style.color = alpha(colors.foreground, 0.32);
      style.textDecorationColor = alpha(colors.foreground, 0.16);
    }
    if (span.form && !core) style.backgroundColor = alpha(colors.success, 0.08);
    decorations.push({ range, style });
    if (span.form && !core) {
      decorations.push({
        range: { start: range.start, end: range.start },
        label: labelText(span),
        labelStyle: { width: labelWidth(span) },
        labelClass:
          'rounded border border-success/40 bg-success/10 px-1 text-xs text-success',
      });
    }
    if (span.passive && !core)
      decorations.push({
        range: { start: range.end, end: range.end },
        label: '★',
        labelClass: 'text-xs text-destructive',
      });
  }
  return decorations;
}

export function drawHighlight(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  span: SentenceSpan,
  boxes: Bounds[],
  related: Bounds[],
) {
  ctx.beginPath();
  ctx.rect(0, 0, size.width, size.height);
  for (const { origin, size } of [...boxes, ...related]) {
    ctx.rect(origin.x, origin.y, size.width, size.height);
  }
  ctx.fillStyle = alpha(colors.card, 0.58);
  ctx.fill('evenodd');
  ctx.beginPath();
  for (const { origin, size: row } of boxes) {
    ctx.roundRect(
      origin.x - 1,
      origin.y + 3,
      Math.min(row.width + 2, size.width - origin.x),
      row.height - 6,
      span.type === 'connector' ? 12 : 5,
    );
  }
  ctx.fillStyle = alpha(span.form ? colors.success : colors.warning, 0.16);
  ctx.fill();
  if (!span.form && span.type !== 'connector') return;
  ctx.strokeStyle = colors.success;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  const box = boxes[0];
  const target = related.at(-1);
  if (!target) return;
  ctx.fillStyle = alpha(colors.success, 0.18);
  for (const { origin, size } of related)
    ctx.fillRect(origin.x, origin.y + 5, size.width, size.height - 10);
  if (target.origin.y !== box.origin.y || target.origin.x >= box.origin.x)
    return;
  const x = box.origin.x + 9;
  const y = box.origin.y + 4;
  const to = target.origin.x + target.size.width / 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo((x + to) / 2, y - 7, to, y);
  ctx.lineTo(to + 4, y - 4);
  ctx.moveTo(to, y);
  ctx.lineTo(to + 6, y + 1);
  ctx.stroke();
}
