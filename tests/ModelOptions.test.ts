import { expect, test } from 'nsh/test';

import { modelOptions } from '../src/api/model-options';
import { fastThinking, findModels } from '../src/feature/models/catalog';
import { provider } from './fixtures/provider-config';

const profile = provider('ready', '代理');

test('模型目录按模型 ID 区分未知、冲突、精确匹配与规范别名', () => {
  for (const id of ['__proto__', 'constructor', 'my-gpt-5.1'])
    expect(
      modelOptions({ ...profile, modelThinking: { [id]: 'auto' } }, id, true)
        .automaticOptions,
    ).toBe('');
  expect(findModels('GPT-5.1').length).toBeGreaterThan(0);
  expect(findModels('alibaba/qwen3-32b')[0].canonical).toBe(
    'alibaba/qwen3-32b',
  );
  expect(findModels('kimi-k2.5').length).toBeGreaterThan(1);
  for (const [id, expected] of [
    ['kimi-k2.5', ''],
    ['o3', '{"reasoning_effort":"low"}'],
    ['qwen3-omni-flash', '{"enable_thinking":false}'],
    ['glm-4.5-flash', '{"thinking":{"type":"disabled"}}'],
    ['google/gemma-4-31b-it:free', '{"reasoning":{"enabled":false}}'],
  ]) {
    expect(
      modelOptions({ ...profile, modelThinking: { [id]: 'auto' } }, id, true)
        .automaticOptions,
    ).toBe(expected);
  }
  expect(
    fastThinking({
      reasoning: true,
      reasoning_options: [{ type: 'budget_tokens', min: 1024 }],
    }),
  ).toBe(undefined);
  expect(
    fastThinking({
      reasoning: true,
      reasoning_options: [
        { type: 'effort', values: ['high', 'minimal', 'low'] },
      ],
    }),
  ).toBe('minimal');
});

test('手写思考参数跨格式优先，保留其他选项和推理摘要', () => {
  const options = (providerOptions: string, minimize = true) =>
    modelOptions(
      {
        ...profile,
        protocol: 'responses',
        modelThinking: { custom: 'none' },
        providerOptions,
      },
      'custom',
      minimize,
    );
  for (const raw of [
    '{"reasoning":{"effort":"high"}}',
    '{"output_config":{"effort":"high"}}',
    '{"enable_thinking":true}',
    '{"thinking":{"type":"enabled"}}',
    '{"chat_template_kwargs":{"enable_thinking":false}}',
    '{"extra_body":{"reasoning_effort":"low"}}',
    '{"extra_body":{"google":{"thinking_config":{"thinking_level":"low"}}}}',
    '{"extra_body":{"google":{"thinking_config":{"thinking_budget":0}}}}',
    '{"extra_body":{"google":{"thinkingConfig":null}}}',
    '{"reasoning":null}',
  ]) {
    const result = options(raw);
    expect(result.providerOptions).toBe(raw);
    expect(result.automaticOptions).toBe('');
  }
  expect(options('', false).automaticOptions).toBe('');
  expect(options('{"metadata":{"thinking":true}}').automaticOptions).toBe(
    '{"reasoning":{"effort":"none"}}',
  );
  expect(
    JSON.parse(
      options('{"top_p":0.8,"reasoning":{"summary":"auto"}}').automaticOptions,
    ),
  ).toEqual({ reasoning: { effort: 'none' } });
  expect(options('{"seed":9007199254740993}').providerOptions).toContain(
    '9007199254740993',
  );
});

test('自动匹配为 Anthropic effort-only 模型生成最低 effort', () => {
  const result = modelOptions(
    {
      ...profile,
      protocol: 'anthropic-messages',
      modelThinking: { 'anthropic-claude-opus-5.5': 'auto' },
    },
    'anthropic-claude-opus-5.5',
    true,
  );
  expect(JSON.parse(result.automaticOptions)).toEqual({
    output_config: { effort: 'low' },
  });
});

test('模型的显式预设按协议生成参数', () => {
  for (const [protocol, model, preset, expected] of [
    ['chat-completions', 'custom/chat', 'low', { reasoning_effort: 'low' }],
    [
      'responses',
      'custom/responses',
      'none',
      { reasoning: { effort: 'none' } },
    ],
    [
      'anthropic-messages',
      'custom/messages',
      'none',
      { thinking: { type: 'disabled' } },
    ],
  ] as const) {
    expect(
      JSON.parse(
        modelOptions(
          { ...profile, protocol, modelThinking: { [model]: preset } },
          model,
          true,
        ).automaticOptions,
      ),
    ).toEqual(expected);
  }
});

test('默认组合保留嵌套参数，同一服务商的模型可独立选档和退出', () => {
  const shared =
    '{"top_p":0.9,"reasoning":{"summary":"auto"},"chat_template_kwargs":{"language":"zh"}}';
  const p = provider('1', '混合代理', {
    modelThinking: { a: 'low', b: 'default', c: 'enable', d: 'high' },
    providerOptions: shared,
  });
  const options = (model: string) => modelOptions(p, model, true);
  expect(JSON.parse(options('gateway/unknown').automaticOptions)).toEqual({
    enable_thinking: false,
    thinking: { type: 'disabled' },
    reasoning_effort: 'none',
    reasoning: { effort: 'none' },
    chat_template_kwargs: { enable_thinking: false },
  });
  expect(JSON.parse(options('a').automaticOptions)).toEqual({
    reasoning_effort: 'low',
  });
  expect(options('b').automaticOptions).toBe('');
  expect(JSON.parse(options('c').automaticOptions)).toEqual({
    enable_thinking: false,
  });
  expect(JSON.parse(options('d').automaticOptions)).toEqual({
    reasoning_effort: 'high',
  });
  expect(modelOptions(p, 'a', false).providerOptions).toBe(shared);
  expect(modelOptions(p, 'unknown', false).providerOptions).toBe(shared);
  expect(p.providerOptions).toBe(shared);
});

test('Messages 自定义采样或开启思考时省略应用温度，关闭思考时保留温度', () => {
  const omit = (providerOptions: string) =>
    modelOptions(
      { ...profile, protocol: 'anthropic-messages', providerOptions },
      'unknown',
      false,
    ).omitTemperature;
  expect(omit('{"top_p":0.8}')).toBe(true);
  expect(omit('{"thinking":{"type":"enabled","budget_tokens":1024}}')).toBe(
    true,
  );
  expect(omit('{"thinking":{"type":"disabled"}}')).toBe(false);
  expect(omit('{"thinking":{"type":"adaptive"}}')).toBe(true);
});
