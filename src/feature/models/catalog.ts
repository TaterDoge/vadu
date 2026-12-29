import { modelData } from './catalog.generated';

type ReasoningOption =
  | { type: 'toggle' }
  | { type: 'effort'; values: string[] }
  | { type: 'budget_tokens'; min?: number; max?: number };

type Capabilities = {
  reasoning: boolean;
  reasoning_options?: ReasoningOption[];
  temperature?: boolean;
  structured_output?: boolean;
};

type Row = [provider: string, canonical: string | null, capabilities: number];
type Catalog = { rows: Record<string, Row[]>; capabilities: Capabilities[] };
let catalog: Catalog | undefined;
let aliases: Map<string, Row[]> | undefined;

// 首次查询才解析。完整 ID 优先，别名只使用目录里明确记录的关联，不猜测版本或代理前缀。
export function findModels(model: string) {
  const { rows, capabilities } = (catalog ??= JSON.parse(modelData) as Catalog);
  let matches = Object.hasOwn(rows, model) ? rows[model] : [];
  if (!matches.length) {
    if (!aliases) {
      aliases = new Map();
      for (const [id, entries] of Object.entries(rows)) {
        const key = id.toLowerCase();
        const list = aliases.get(key) ?? [];
        list.push(...entries);
        aliases.set(key, list);
        for (const row of entries) {
          const canonical = row[1]?.toLowerCase();
          if (!canonical || canonical === key) continue;
          const related = aliases.get(canonical) ?? [];
          related.push(row);
          aliases.set(canonical, related);
        }
      }
    }
    matches = aliases.get(model.toLowerCase()) ?? [];
  }
  return matches.map(([provider, canonical, index]) => ({
    provider,
    canonical,
    capabilities: capabilities[index],
  }));
}

export type ModelMatch = ReturnType<typeof findModels>[number];

export function fastThinking(
  model: Capabilities,
  levels: readonly ('none' | 'minimal' | 'low')[] = ['none', 'minimal', 'low'],
) {
  const options = model.reasoning_options;
  if (!model.reasoning || !options?.length) return;
  if (options.some((option) => option.type === 'toggle')) return 'toggle';
  const effort = options.find((option) => option.type === 'effort');
  return levels.find((level) => effort?.values.includes(level));
}
