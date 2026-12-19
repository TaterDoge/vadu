import { hasFields, isRecord } from '../../../lib/utils/record';
import { invalidConfig } from '../validation';

export type PromptTemplate = {
  systemPrompt: string;
  prompt: string;
};

export type PromptDraft = PromptTemplate & { name: string };

export type TranslationPrompt = PromptDraft & { id: string };

export type TranslationPromptSettings = {
  activeId: string;
  custom: TranslationPrompt[];
};

export const promptNameLimit = 80;
export const promptTextLimit = 4_000;
export const customPromptLimit = 50;
export const promptJsonLimit = 2_500_000;
export const standardPromptId = 'standard';
export const originalMessage = '{{input}}';

export const promptVariables = {
  input: '原文',
  sourceLanguage: '源语言',
  targetLanguage: '目标语言',
} as const;

type PromptVariable = keyof typeof promptVariables;
const variablePattern = /\{\{([^{}]*)\}\}/g;

const standardSystemPrompt = `You are a professional {{targetLanguage}} native translator who needs to fluently translate text into {{targetLanguage}}.

## Translation Rules
1. Output only the translated content, without explanations or additional content (such as "Here's the translation:" or "Translation as follows:")
2. The returned translation must maintain exactly the same number of paragraphs and format as the original text.
3. If the text contains HTML tags, consider where the tags should be placed in the translation while maintaining fluency.
4. For content that should not be translated (such as proper nouns, code, etc.), keep the original text.`;
const translateToTargetMessage =
  'Translate to {{targetLanguage}}:\n\n\n{{input}}';

export const builtinPrompts = [
  {
    id: standardPromptId,
    name: '标准翻译',
    description: '忠实传达原意，适合大多数文本。',
    systemPrompt: standardSystemPrompt,
    prompt: translateToTargetMessage,
  },
  {
    id: 'natural',
    name: '自然表达',
    description: '按目标语言的习惯调整措辞，适合对话和文章。',
    systemPrompt: `${standardSystemPrompt}
5. Use idiomatic wording and natural sentence structure in {{targetLanguage}}. Adjust phrasing and word order for fluency while preserving the original meaning, tone, register, and technical terms.`,
    prompt: translateToTargetMessage,
  },
] satisfies (TranslationPrompt & { description: string })[];

export const defaultTranslationPrompts: TranslationPromptSettings = {
  activeId: standardPromptId,
  custom: [],
};

export function findPrompt(settings: TranslationPromptSettings, id: string) {
  return (
    builtinPrompts.find((item) => item.id === id) ??
    settings.custom.find((item) => item.id === id)
  );
}

export function renderPrompt(
  template: string,
  values: Record<PromptVariable, string>,
) {
  // 一次替换，原文里的花括号按字面量发送。
  return template.replace(
    variablePattern,
    (_match, key: string) => values[key.trim() as PromptVariable],
  );
}

export function decodePromptDraft(value: unknown): PromptDraft {
  if (
    !hasFields(value, ['name', 'systemPrompt', 'prompt']) ||
    typeof value.name !== 'string' ||
    typeof value.systemPrompt !== 'string' ||
    typeof value.prompt !== 'string'
  )
    throw invalidConfig('提示词格式无效。');
  const name = value.name.trim();
  if (!name || name.length > promptNameLimit || /[\r\n]/.test(name)) {
    throw invalidConfig(`请输入 1 到 ${promptNameLimit} 字符的提示词名称。`);
  }
  return {
    name,
    ...decodePromptTemplate({
      systemPrompt: value.systemPrompt,
      prompt: value.prompt,
    }),
  };
}

export function decodePromptTemplate(value: PromptTemplate): PromptTemplate {
  if (
    value.systemPrompt.length > promptTextLimit ||
    value.prompt.length > promptTextLimit
  ) {
    throw invalidConfig(`系统指令和用户消息各最多 ${promptTextLimit} 字符。`);
  }
  const systemPrompt = value.systemPrompt.trim();
  const prompt = value.prompt.trim();
  const variables = (text: string) =>
    [...text.matchAll(variablePattern)].map(([, key]) => key.trim());
  const systemVariables = variables(systemPrompt);
  const messageVariables = variables(prompt);
  if (
    [...systemVariables, ...messageVariables].some(
      (key) => !Object.hasOwn(promptVariables, key),
    )
  ) {
    throw invalidConfig('提示词含有不支持的变量。');
  }
  if (systemVariables.includes('input')) {
    throw invalidConfig('请将 {{input}} 原文变量放在用户消息中。');
  }
  if (messageVariables.filter((key) => key === 'input').length !== 1) {
    throw invalidConfig('用户消息必须包含一次 {{input}} 原文变量。');
  }
  return { systemPrompt, prompt };
}

export function decodeTranslationPrompts(
  value: unknown,
): TranslationPromptSettings {
  return decodePromptList(value, builtinPrompts, standardPromptId);
}

export function decodePromptList(
  value: unknown,
  builtin: TranslationPrompt[],
  defaultId: string,
): TranslationPromptSettings {
  if (!isRecord(value)) throw invalidConfig();
  const items = value.custom === undefined ? [] : value.custom;
  if (!Array.isArray(items) || items.length > customPromptLimit)
    throw invalidConfig();
  const ids = new Set(builtin.map(({ id }) => id));
  const custom = items.map((item: unknown): TranslationPrompt => {
    if (
      !hasFields(item, ['id', 'name', 'systemPrompt', 'prompt']) ||
      typeof item.id !== 'string' ||
      !/^[a-z0-9-]{1,64}$/.test(item.id) ||
      ids.has(item.id)
    ) {
      throw invalidConfig('提示词 ID 无效或重复。');
    }
    ids.add(item.id);
    const { id, ...draft } = item;
    return { id, ...decodePromptDraft(draft) };
  });
  const activeId =
    typeof value.activeId === 'string' && ids.has(value.activeId)
      ? value.activeId
      : defaultId;
  return { activeId, custom };
}
