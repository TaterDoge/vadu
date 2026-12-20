import { hasFields } from '../../lib/utils/record';
import { createLocator, type SentenceRange } from './locate';

export const roles = {
  subject: '主语',
  predicate: '谓语',
  object: '宾语',
  complement: '补语',
  attributive: '定语',
  adverbial: '状语',
  appositive: '同位语',
  connector: '连接词',
};

export const forms = [
  '',
  'clause',
  'infinitive',
  'gerund',
  'present_participle',
  'past_participle',
] as const;

// 严格结构化输出要求每个声明的对象字段都必填。用短行让普通成分只生成角色和引文。
export const sentenceSchema = {
  title: 'SentenceAnalysis',
  type: 'object',
  properties: {
    annotations: {
      type: 'array',
      items: { type: 'array', items: { type: 'string' } },
    },
  },
  required: ['annotations'],
  additionalProperties: false,
};

export type SentenceSpan = SentenceRange & {
  id: string;
  type: keyof typeof roles;
  form: (typeof forms)[number];
  parentId: string;
  target?: SentenceRange;
  label: string;
  passive: boolean;
  restored: string;
  note: string;
};
export type SentenceAnalysis = {
  text: string;
  annotations: SentenceSpan[];
  incomplete?: boolean;
};

export function isSentenceInput(text: string) {
  return (
    !!text.trim() &&
    text.length <= 1200 &&
    !/[\r\n\u2028\u2029]/.test(text.trim())
  );
}

function invalid(): never {
  throw new Error('句法标注无效。');
}

function decodeRow(
  row: unknown,
  locate: ReturnType<typeof createLocator>,
  id: string,
): SentenceSpan | undefined {
  if (
    !Array.isArray(row) ||
    row.length < 2 ||
    row.length > 9 ||
    !row.every((item) => typeof item === 'string')
  )
    return;
  const [role, quote, ...tags] = row;
  if (!Object.hasOwn(roles, role)) return;
  let form: SentenceSpan['form'] = '';
  let occurrence = 0;
  let head = '';
  let label = '';
  let restored = '';
  let note = '';
  let passive = false;
  for (const tag of tags) {
    if (!tag || /[\r\n\u2028\u2029]/.test(tag) || /^[a-z]+=\s*$/.test(tag))
      return;
    const kind = forms.find((candidate) => candidate === tag);
    if (kind && !form) form = kind;
    else if (tag === 'passive' && !passive) passive = true;
    else if (/^#[1-9]\d{0,3}$/.test(tag) && !occurrence)
      occurrence = Number(tag.slice(1));
    else if (tag.startsWith('head=') && !head) head = tag.slice(5);
    else if (tag.startsWith('label=') && !label) label = tag.slice(6);
    else if (tag.startsWith('restore=') && !restored) restored = tag.slice(8);
    else if (tag.startsWith('note=') && !note) note = tag.slice(5);
    else return;
  }
  if (
    head.length > 1200 ||
    label.length > 32 ||
    restored.length > 1200 ||
    note.length > 500
  )
    return;
  const range = locate(quote, occurrence);
  if (!range) return;
  const target = head ? locate(head) : undefined;
  return {
    ...range,
    id,
    type: role as keyof typeof roles,
    form,
    parentId: '',
    label,
    passive,
    restored,
    note,
    // 先行词没有独立标注也可关联。关联不明时只省去箭头。
    target:
      target && (target.end <= range.start || target.start >= range.end)
        ? target
        : undefined,
  };
}

// 父子关系来自原文范围，后到的从句也能接纳先到的成分。
function nest(spans: SentenceSpan[]) {
  const groups = spans
    .filter((item) => item.form)
    .sort((a, b) => a.end - a.start - (b.end - b.start));
  return spans.map((item) => {
    const parent = groups.find(
      (group) =>
        group.start <= item.start &&
        item.end <= group.end &&
        (!item.form || group.start < item.start || item.end < group.end),
    );
    return parent ? { ...item, parentId: parent.id } : item;
  });
}

function hasGaps(text: string, spans: SentenceSpan[]) {
  // 从句和非谓语短语的外框不能代替内部成分，逐层检查词语覆盖情况。
  const ordered = [...spans].sort((a, b) => a.start - b.start);
  function uncovered(id: string, start: number, end: number) {
    let cursor = start;
    for (const span of ordered) {
      if (span.parentId !== id) continue;
      if (
        span.start > cursor &&
        /[\p{L}\p{N}]/u.test(text.slice(cursor, span.start))
      )
        return true;
      cursor = Math.max(cursor, span.end);
    }
    return /[\p{L}\p{N}]/u.test(text.slice(cursor, end));
  }
  return (
    uncovered('', 0, text.length) ||
    spans.some((group) => {
      if (!group.form) return false;
      if (group.form !== 'clause' && !/\s/.test(group.text)) return false;
      return (
        uncovered(group.id, group.start, group.end) ||
        !spans.some(
          (item) => item.parentId === group.id && item.type === 'predicate',
        )
      );
    })
  );
}

export const rowLimit = 96;

export function createSentenceBuilder(text: string) {
  const locate = createLocator(text);
  const spans: SentenceSpan[] = [];
  let count = 0;
  let rejected = false;
  let preview: SentenceAnalysis | undefined;

  function append(row: unknown) {
    if (++count > rowLimit) invalid();
    const item = decodeRow(row, locate, String(count));
    if (!item) {
      rejected = true;
      return;
    }
    if (
      spans.some(
        (other) =>
          other.start === item.start &&
          other.end === item.end &&
          other.type === item.type &&
          other.form === item.form,
      )
    )
      return;
    spans.push(item);
  }

  function snapshot() {
    if (!spans.length || preview?.annotations.length === spans.length) return;
    preview = { text, annotations: nest(spans) };
    return preview;
  }

  function finish(truncated = false) {
    const result = snapshot() ?? preview;
    if (!result) invalid();
    return truncated || rejected || hasGaps(text, result.annotations)
      ? { ...result, incomplete: true }
      : result;
  }
  return { append, snapshot, finish };
}

export function sentenceRows(value: unknown): unknown[] {
  if (
    !hasFields(value, ['annotations']) ||
    !Array.isArray(value.annotations) ||
    value.annotations.length > rowLimit
  )
    invalid();
  return value.annotations;
}

export function parseSentence(text: string, value: unknown): SentenceAnalysis {
  const builder = createSentenceBuilder(text);
  sentenceRows(value).forEach(builder.append);
  return builder.finish();
}
