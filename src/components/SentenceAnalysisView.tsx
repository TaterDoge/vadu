import {
  type Bounds,
  Canvas,
  cleanup,
  computed,
  createAnimatedValue,
  effect,
  type JSX,
  linkedSignal,
  Overlay,
  reduceMotion,
  signal,
  Text,
  View,
  windowSize,
} from 'nsh';

import { Button } from '@/components/ui/button';
import { Editor, type EditorRef } from '@/components/ui/editor';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Toggle } from '@/components/ui/toggle';
import { colors, font } from '@/lib/ui/theme';

import type {
  SentenceAnalysis,
  SentenceSpan,
} from '../feature/sentence/analysis';
import {
  drawHighlight,
  labelWidth,
  sentenceDecorations,
  sentenceLayout,
  spanTitle,
} from './sentence-layout';
import {
  drawMarks,
  markDuration,
  markSequence,
  strokeDuration,
} from './sentence-marks';

export function SentencePending(props: { text: string }) {
  return (
    <View class="gap-2 rounded-lg bg-card p-2">
      <View
        class="flex-row items-center gap-2"
        accessibilityLiveRegion="polite"
      >
        <Spinner size="sm" tint={colors.mutedForeground} />
        <Text class="text-sm text-muted-foreground">正在分析原句…</Text>
      </View>
      <Text style={{ fontSize: 15, lineHeight: 30 }} class="text-foreground">
        {props.text}
      </Text>
    </View>
  );
}

function Explanation(props: { span: SentenceSpan; target?: string }) {
  return (
    <View class="gap-0.5" accessibilityLiveRegion="polite">
      <Text class="text-sm font-semibold text-foreground">
        {spanTitle(props.span)}
      </Text>
      <If when={props.target}>
        <Text class="text-sm text-success">{'→ ' + props.target}</Text>
      </If>
      <If when={props.span.restored}>
        <Text class="text-sm leading-5 text-foreground">
          {'还原为 ' + props.span.restored}
        </Text>
      </If>
      <If when={props.span.note}>
        <Text class="text-sm leading-5 text-muted-foreground">
          {props.span.note}
        </Text>
      </If>
    </View>
  );
}

export function SentenceAnalysisView(props: {
  analysis: SentenceAnalysis;
  actions?: JSX.Element;
  onRetry?: () => void;
}) {
  const editor = signal<EditorRef>();
  const setEditor = (node: EditorRef) => editor.set(node);
  const width = signal(0);
  const core = signal(false);
  const split = signal(false);
  const pinned = signal<string | null>(null);
  const layout = computed(() => sentenceLayout(props.analysis, split()));
  const find = (id?: string | null) =>
    layout().spans.find((span) => span.id === id);
  // 标签和文本悬浮提示都绑定到当前布局，窗口缩放或切换标注后旧锚点失效。
  function emptyTip(): { span: SentenceSpan; anchor: Bounds } | null {
    editor();
    layout();
    core();
    width();
    return null;
  }
  const hover = linkedSignal(emptyTip);
  const label = linkedSignal(emptyTip);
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
  const groups = computed(() =>
    core() ? [] : measured().filter((item) => item.span.form),
  );
  const selected = () => find(pinned());
  const tip = () => label() ?? hover();
  const active = () => tip()?.span ?? selected();
  const outlined = () => measured().find((item) => item.span === active());
  const options = computed(() => [
    { value: '', title: '全部标注' },
    ...layout().spans.map((item) => ({
      value: item.id,
      title: spanTitle(item) + ' · ' + item.text.slice(0, 22),
    })),
  ]);
  function tipAnchor(anchor: Bounds) {
    // 显式把中心限制在窗口内，避免窄预览中较长的还原句越过左右边缘。
    const width = windowSize().width;
    const edge = Math.min(width / 2, 153);
    const x = Math.max(
      edge,
      Math.min(width - edge, anchor.origin.x + anchor.size.width / 2),
    );
    return {
      origin: { x, y: anchor.origin.y },
      size: { width: 0, height: anchor.size.height },
    };
  }
  function clear() {
    finishDrawing();
    pinned.set(null);
    hover.set(null);
  }
  return (
    <View
      class="gap-2 rounded-lg bg-card p-2"
      testID="sentence-analysis"
      focusable={false}
    >
      <View>
        <Editor
          ref={setEditor}
          onLayout={({ bounds }) => width.set(bounds.size.width)}
          testID="sentence-original"
          accessibilityLabel="原句语法标注"
          value={layout().text}
          readOnly
          softWrap
          minRows={1}
          lineNumbers={false}
          activeLine={false}
          indentGuides={false}
          folding={false}
          highlighting={false}
          scrollBeyondLastLine={false}
          fontFamily={font.sans}
          fontSize={15}
          lineHeight={
            core() || !layout().spans.some((span) => span.passive) ? 32 : 40
          }
          class="text-foreground"
          style={{
            backgroundColor: colors.card,
            borderWidth: 0,
            flexShrink: 0,
          }}
          decorations={sentenceDecorations(
            layout(),
            core(),
            core() || !measured().length,
          )}
          onHover={(event) => {
            const span = layout().at(event.offset);
            hover.set(span ? { span, anchor: event.pageBounds } : null);
          }}
          onHoverEnd={() => hover.set(null)}
          onTextPress={({ offset }) => {
            finishDrawing();
            const span = layout().at(offset);
            hover.set(null);
            pinned.set(span && span.id !== pinned() ? span.id : null);
          }}
        />
        <If when={marks().length}>
          <Canvas
            testID="sentence-marks"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              pointerEvents: 'none',
            }}
            draw={(ctx) => drawMarks(ctx, marks(), clock)}
          />
        </If>
        <If when={outlined()}>
          {(group) => (
            <Canvas
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                pointerEvents: 'none',
              }}
              draw={(ctx, size) => {
                const { span, boxes, related } = group();
                drawHighlight(ctx, size, span, boxes, related);
              }}
            />
          )}
        </If>
        <Each of={groups()}>
          {(item) => (
            <View
              testID={'sentence-label-' + item().span.id}
              accessibilityLabel={spanTitle(item().span)}
              role="button"
              style={{
                position: 'absolute',
                top:
                  item().boxes[0].origin.y +
                  (item().boxes[0].size.height - 24) / 2,
                left: item().boxes[0].origin.x,
                width: labelWidth(item().span),
                height: 24,
                cursor: 'pointer',
              }}
              onMouseEnter={({ pagePosition, position }) => {
                finishDrawing();
                hover.set(null);
                label.set({
                  span: item().span,
                  anchor: {
                    origin: {
                      x: pagePosition.x - position.x,
                      y: pagePosition.y - position.y,
                    },
                    size: { width: labelWidth(item().span), height: 24 },
                  },
                });
              }}
              onMouseLeave={() => label.set(null)}
              onPress={() =>
                pinned.set(pinned() === item().span.id ? null : item().span.id)
              }
            />
          )}
        </Each>
      </View>
      <If when={tip()}>
        {(info) => (
          <Overlay
            anchor={tipAnchor(info().anchor)}
            placement={info().anchor.origin.y < 130 ? 'bottom' : 'top'}
            offset={4}
            margin={8}
            class="rounded-lg border border-line bg-popover p-2 shadow-md"
            style={{
              maxWidth: Math.min(290, windowSize().width - 16),
              pointerEvents: 'none',
            }}
          >
            <Explanation span={info().span} target={info().span.target?.text} />
          </Overlay>
        )}
      </If>
      <View class="flex-row flex-wrap items-center justify-between gap-2">
        <View class="flex-row items-center gap-1">
          {props.actions}
          <Toggle
            size="sm"
            variant="tint"
            pressed={core()}
            onPressedChange={(next) => {
              clear();
              core.set(next);
            }}
          >
            只看主干
          </Toggle>
          <Toggle
            size="sm"
            variant="tint"
            pressed={split()}
            onPressedChange={(next) => {
              clear();
              split.set(next);
            }}
          >
            断句
          </Toggle>
        </View>
        <View class="flex-row items-center gap-2">
          <Text class="text-xs text-foreground underline">主语</Text>
          <Text class="text-xs text-info underline decoration-wavy">谓语</Text>
          <Text class="text-xs text-foreground underline decoration-double">
            宾语
          </Text>
        </View>
      </View>
      <If when={props.analysis.incomplete}>
        <View
          class="flex-row flex-wrap items-center gap-1"
          accessibilityLiveRegion="polite"
        >
          <Text class="text-xs text-muted-foreground">
            仅显示已匹配的部分标注
          </Text>
          <If when={props.onRetry}>
            <Button size="sm" variant="ghost" onPress={() => props.onRetry?.()}>
              重新分析
            </Button>
          </If>
        </View>
      </If>
      <Select
        value={pinned()}
        placeholder="查看语法解释"
        onValueChange={(id) => {
          finishDrawing();
          pinned.set(id || null);
        }}
      >
        <SelectTrigger
          accessibilityLabel="查看语法解释"
          testID="sentence-explain"
          style={{ width: '100%', height: 28 }}
        />
        <SelectContent cover={false}>
          <Each of={options()}>
            {(item) => (
              <SelectItem value={item().value}>{item().title}</SelectItem>
            )}
          </Each>
        </SelectContent>
      </Select>
      <If when={selected()}>
        {(span) => <Explanation span={span()} target={span().target?.text} />}
      </If>
    </View>
  );
}
