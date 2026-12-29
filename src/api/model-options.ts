import {
  fastThinking,
  findModels,
  type ModelMatch,
} from '../feature/models/catalog';
import type { ProviderProfile } from '../feature/settings/providers/config';
import {
  thinkingForModel,
  type ThinkingPreset,
} from '../feature/settings/providers/thinking';
import { isRecord } from '../lib/utils/record';

type Protocol = ProviderProfile['protocol'];
type Options = Record<string, unknown>;

type ModelOptions = {
  providerOptions: string;
  automaticOptions: string;
  omitTemperature: boolean;
  omitSchema: boolean;
};

// 模型能力只决定可选等级，不能把任意兼容接口的 toggle 都当成同一个字段。
function preset({ provider, capabilities }: ModelMatch, protocol: Protocol) {
  // Messages 的 effort 不接受 none 或 minimal，只有目录声明 toggle 才能关闭。
  const messages = protocol === 'anthropic-messages';
  const level = fastThinking(capabilities, messages ? ['low'] : undefined);
  if (!level) return;
  if (messages)
    return level === 'toggle' ? disabled : { output_config: { effort: level } };
  if (protocol === 'chat-completions' && provider === 'openrouter') {
    return level === 'toggle' || level === 'none'
      ? { reasoning: { enabled: false } }
      : { reasoning: { effort: level } };
  }
  if (level === 'toggle') {
    if (provider === 'alibaba' || provider === 'alibaba-cn')
      return { enable_thinking: false };
    if (
      protocol === 'chat-completions' &&
      [
        'deepseek',
        'zai',
        'zhipuai',
        'moonshotai',
        'moonshotai-cn',
        'minimax',
        'minimax-cn',
      ].includes(provider)
    )
      return disabled;
    return;
  }
  return protocol === 'responses'
    ? { reasoning: { effort: level } }
    : { reasoning_effort: level };
}

const disabled = { thinking: { type: 'disabled' } };
const template = { chat_template_kwargs: { enable_thinking: false } };
const combined = {
  enable_thinking: false,
  ...disabled,
  reasoning_effort: 'none',
  reasoning: { effort: 'none' },
  ...template,
};

export function matchThinking(
  matches: ModelMatch[],
  protocol: Protocol,
): Options | 'unknown' | 'conflict' | 'unsupported' {
  if (!matches.length) return 'unknown';
  const first = preset(matches[0], protocol);
  const expected = JSON.stringify(first);
  if (matches.some((m) => JSON.stringify(preset(m, protocol)) !== expected))
    return 'conflict';
  return first ?? 'unsupported';
}

function resolveThinking(
  choice: ThinkingPreset,
  matches: ModelMatch[],
  protocol: Protocol,
): Options | undefined {
  switch (choice) {
    case 'combined':
      return combined;
    case 'default':
      return;
    case 'auto': {
      const result = matchThinking(matches, protocol);
      return typeof result === 'string' ? undefined : result;
    }
    case 'thinking':
      return disabled;
    case 'enable':
      return { enable_thinking: false };
    case 'router':
      return { reasoning: { enabled: false } };
    case 'template':
      return template;
    default:
      if (protocol === 'anthropic-messages')
        return choice === 'none'
          ? disabled
          : { output_config: { effort: choice } };
      return protocol === 'responses'
        ? { reasoning: { effort: choice } }
        : { reasoning_effort: choice };
  }
}

const directThinkingKeys = [
  'enable_thinking',
  'enableThinking',
  'thinking_budget_tokens',
  'thinking_level',
  'thinking',
  'reasoning_effort',
  'think',
  'thinking_budget',
  'thinkingConfig',
  'thinking_config',
  'reasoning_budget',
  'reasoningEffort',
];

export function hasManualThinking(options: Options): boolean {
  if (
    directThinkingKeys.some((key) => Object.hasOwn(options, key)) ||
    Object.keys(options).some((key) => key.endsWith('_thinking_level'))
  )
    return true;

  if (
    isRecord(options.output_config) &&
    Object.hasOwn(options.output_config, 'effort')
  )
    return true;

  const { reasoning } = options;
  if (
    'reasoning' in options &&
    (!isRecord(reasoning) ||
      ['effort', 'enabled', 'max_tokens', 'budget_tokens'].some((key) =>
        Object.hasOwn(reasoning, key),
      ))
  )
    return true;

  const extra = options.extra_body;
  const google = isRecord(extra) ? extra.google : undefined;
  if (
    isRecord(google) &&
    (Object.hasOwn(google, 'thinking_config') ||
      Object.hasOwn(google, 'thinkingConfig'))
  )
    return true;
  return [options.chat_template_kwargs, extra].some(
    (value) => isRecord(value) && hasManualThinking(value),
  );
}

export function modelOptions(
  profile: Pick<
    ProviderProfile,
    'protocol' | 'providerOptions' | 'modelThinking'
  >,
  model: string,
  minimize: boolean,
): ModelOptions {
  const manual: Options = JSON.parse(profile.providerOptions || '{}');
  const thinking = isRecord(manual.thinking) ? manual.thinking.type : undefined;
  const matches = findModels(model);
  const result: ModelOptions = {
    providerOptions: profile.providerOptions,
    automaticOptions: '',
    omitTemperature:
      (matches.length > 0 &&
        matches.every((m) => m.capabilities.temperature === false)) ||
      (profile.protocol === 'anthropic-messages' &&
        (Object.hasOwn(manual, 'top_p') ||
          thinking === 'enabled' ||
          thinking === 'adaptive')),
    omitSchema:
      matches.length > 0 &&
      matches.every((m) => m.capabilities.structured_output === false),
  };
  if (!minimize || hasManualThinking(manual)) return result;
  const automatic = resolveThinking(
    thinkingForModel(profile.modelThinking, model),
    matches,
    profile.protocol,
  );
  if (automatic) result.automaticOptions = JSON.stringify(automatic);
  return result;
}
