import {
  type Bounds,
  cleanup,
  computed,
  createAnimatedValue,
  effect,
  linkedSignal,
  reduceMotion,
} from 'nsh';

import type { EditorRef } from '@/components/ui/editor';

import type { SentenceSpan } from '../feature/sentence/analysis';
import { labelWidth, type sentenceLayout } from './sentence-layout';
import { markDuration, markSequence, strokeDuration } from './sentence-marks';

export function useSentenceMeasurement(
  editor: () => EditorRef | undefined,
  width: () => number,
  layout: () => ReturnType<typeof sentenceLayout>,
  core: () => boolean,
) {
  // 普通角色只改字色，不影响字宽。只有标签、星号或换行变化才需重测已有片段。
  const geometry = computed(() => {
    const current = layout();
    return JSON.stringify([
      width(),
      current.text,
      !core(),
      current.spans
        .filter((span) => span.form || span.passive)
        .map((span) => span.id),
    ]);
  });
  const rows = computed(() => {
    geometry();
    return new Map<string, Bounds[]>();
  });
  type Measurement = {
    items: { span: SentenceSpan; boxes: Bounds[]; related: Bounds[] }[];
    marks: ReturnType<typeof markSequence>;
  };
  // 原生坐标返回前使用编辑器下划线，避免旧标注停留在换行前的位置。
  const measurement = linkedSignal<Measurement>(() => {
    geometry();
    return { items: [], marks: [] };
  });
  const measured = () => measurement().items;
  const marks = () => measurement().marks;
  const drawn = new Set<string>();
  const clock = createAnimatedValue(0);
  function finishDrawing() {
    clock.set(markDuration);
  }
  cleanup(finishDrawing);
  effect(() => {
    const ref = editor();
    if (!ref || !width()) return;
    const current = layout();
    const labelsVisible = !core();
    const animate = labelsVisible && !reduceMotion();
    const rowsByRange = rows();
    let disposed = false;
    // 等行内标签排版完成，再读取每一行的范围。换行和窗口缩放会使旧坐标失效。
    const frame = requestAnimationFrame(() => {
      const measuring = new Map<string, Promise<Bounds[]>>();
      const measure = (
        span: Pick<SentenceSpan, 'start' | 'end'>,
        group: boolean,
      ) => {
        const key = `${span.start}-${span.end}-${group}`;
        const cached = rowsByRange.get(key);
        if (cached) return cached;
        const pending = measuring.get(key);
        if (pending) return pending;
        const work = ref.rangeBounds(current.range(span)).then((rows) => {
          const boxes = rows.map((row) => row.bounds);
          // 行内标签和首词共用文本起点。单独指向连接词时，排除标签占用的宽度。
          if (boxes.length && !group && labelsVisible) {
            const prefix = current.spans.find(
              (item) => item.form && item.start === span.start,
            );
            if (prefix) {
              const inset = labelWidth(prefix);
              const { origin, size } = boxes[0];
              if (size.width > inset)
                boxes[0] = {
                  origin: { ...origin, x: origin.x + inset },
                  size: { ...size, width: size.width - inset },
                };
            }
          }
          if (!disposed && boxes.length) rowsByRange.set(key, boxes);
          return boxes;
        });
        measuring.set(key, work);
        return work;
      };
      void Promise.all(
        current.spans.map(async (span) => {
          const [boxes, related] = await Promise.all([
            measure(span, !!span.form),
            span.target ? measure(span.target, false) : [],
          ]);
          return { span, boxes, related };
        }),
      )
        .then((items) => {
          if (disposed) return;
          const visible = items.filter((item) => item.boxes.length);
          const next = labelsVisible ? markSequence(visible, drawn) : [];
          measurement.set({ items: visible, marks: next });
          if (!labelsVisible) return;
          const duration = next.reduce(
            (end, mark) => Math.max(end, mark.start + strokeDuration),
            0,
          );
          for (const mark of next) drawn.add(mark.span.id);
          if (animate && duration > 0) {
            clock.set(0);
            void clock.timing(duration, { duration, easing: 'linear' });
          } else finishDrawing();
        })
        .catch(() => {
          // 取不到原生坐标时保留编辑器自带的下划线。
          if (disposed) return;
          measurement.set({ items: [], marks: [] });
        });
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
    };
  });
  return { measured, marks, clock, finishDrawing };
}
