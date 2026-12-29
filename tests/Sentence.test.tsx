import { expect, open, test } from 'nsh/test';

import { sentenceLayout, spanTitle } from '../src/components/sentence-layout';
import {
  markDuration,
  markSequence,
  strokeDuration,
} from '../src/components/sentence-marks';
import {
  isSentenceInput,
  parseSentence,
} from '../src/feature/sentence/analysis';
import { sampleAnalysis, sampleResponse } from '../src/feature/sentence/sample';
import { createSentenceParser } from '../src/feature/sentence/stream';
import {
  llmResponses,
  plainTranslationBody,
  translationBody,
} from './fixtures/llm-responses';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';

const input = 'id:translation-source-input';
const action = 'id:sentence-action-ready';
const result = 'id:sentence-analysis';
const route = 'POST https://example.com/v1/chat/completions';
const headers = { 'content-type': 'text/event-stream' };
const ready = provider('ready', '服务商', {
  model: ['demo-model', 'next-model'],
});
const viewport = {
  platform: 'macos',
  width: 480,
  height: 960,
  reducedMotion: true,
} as const;
const json = JSON.stringify(sampleResponse);
const analysis = { headers, body: plainTranslationBody(json) };
const translation = { headers, body: translationBody('原有译文') };
const sentence = sampleAnalysis.text;

const rows = sampleResponse.annotations;
const firstPart = '{"annotations":[' + JSON.stringify(rows[0]);
const chunk = (content: string) =>
  plainTranslationBody(content).split('data: [DONE]')[0];

test('每行闭合即发布，后到的父项可收纳子项，跨包引号和括号不干扰分界', () => {
  const parser = createSentenceParser(sentence);
  const note = '"}][{\\😀';
  expect(parser.push('```json\n' + firstPart)?.annotations[0].text).toBe(
    'The committee',
  );
  const second = ',' + JSON.stringify(['connector', 'which', 'note=' + note]);
  for (const char of second.slice(0, -1))
    expect(parser.push(char)).toBeUndefined();
  const child = parser.push(']')!;
  expect(child.annotations[1].note).toBe(note);
  expect(child.annotations[1].parentId).toBe('');
  const next = parser.push(',' + JSON.stringify(rows[3]))!;
  expect(next.annotations[1].parentId).toBe(next.annotations[2].id);
  expect(child.annotations[1].parentId).toBe('');
  expect(next.annotations[2].target?.text).toBe('decision');
  parser.push(']}\n```');
  expect(parser.finish().incomplete).toBe(true);
});

test('紧凑响应按字符到达，主干在前三行可见，收尾复用完整预览', () => {
  const parser = createSentenceParser(sentence);
  let preview;
  let count = 0;
  for (const char of json) {
    const snapshot = parser.push(char);
    if (!snapshot) continue;
    count++;
    expect(snapshot.annotations.length).toBe(count);
    expect(snapshot.incomplete).toBeUndefined();
    if (count === 3)
      expect(snapshot.annotations.map((item) => item.type)).toEqual([
        'subject',
        'predicate',
        'object',
      ]);
    preview = snapshot;
  }
  expect(count).toBe(19);
  expect(parser.finish()).toBe(preview);
  expect(preview).toEqual(sampleAnalysis);
  expect(json.length < 1100).toBe(true);
});

test('截断保留完整前缀，拒绝错误根对象、越界输出和损坏分隔符后的附加数据', () => {
  for (const tail of [
    '',
    ',["object",',
    ',["bad",]',
    ']}bad',
    '],"other":[["predicate","has postponed"]',
  ]) {
    const broken = createSentenceParser(sentence);
    broken.push(firstPart + tail);
    const partial = broken.finish();
    expect(partial.incomplete).toBe(true);
    expect(partial.annotations.map((item) => item.text)).toEqual([
      'The committee',
    ]);
  }
  for (const bad of ['{"annotations":[', firstPart + '],"extra":1}']) {
    const broken = createSentenceParser(sentence);
    broken.push(bad);
    expect(() => broken.finish()).toThrow();
  }
  expect(() =>
    createSentenceParser(sentence).push(' '.repeat(65537)),
  ).toThrow();
  expect(() =>
    createSentenceParser(sentence).push(
      JSON.stringify({ annotations: Array(97).fill(rows[0]) }),
    ),
  ).toThrow();
});

test('外框或先行词失配不丢内部成分，重复行不重描，错行不阻断后续标注', () => {
  const parser = createSentenceParser(sentence);
  const data = {
    annotations: [
      rows[0],
      rows[0],
      ['adverbial', 'unknown', 'clause'],
      ['predicate', 'has postponed', 'note=现在完成时'],
      ['attributive', 'which was expected last week', 'clause', 'head=missing'],
      rows[4],
      rows[5],
      [
        'appositive',
        'that the proposal could undermine public trust',
        'clause',
      ],
      rows[14],
      rows[15],
      rows[17],
      rows[18],
    ],
  };
  const preview = parser.push(JSON.stringify(data))!;
  expect(preview.annotations.map((item) => item.text)).toEqual([
    'The committee',
    'has postponed',
    'which was expected last week',
    'which',
    'was expected',
    'if',
    'implemented',
    'could undermine',
    'public trust',
  ]);
  expect(preview.annotations[1].note).toBe('现在完成时');
  expect(preview.annotations[2].target).toBeUndefined();
  expect(preview.annotations[3].parentId).toBe(preview.annotations[2].id);
  const final = parser.finish();
  expect(final.incomplete).toBe(true);
  expect(final.annotations).toEqual(preview.annotations);
  const mixed = createSentenceParser('We left.');
  mixed.push('{"annotations":[null,["subject","We"],["predicate","left"]]}');
  expect(mixed.finish().annotations).toHaveLength(2);
});

test('仅有主干、从句外框或非谓语外框均提示不完整，标点不计入缺失', () => {
  expect(sampleAnalysis.incomplete).toBeUndefined();
  for (const annotations of [
    rows.slice(0, 3),
    rows.filter((_, i) => i !== 5),
    rows.filter((_, i) => i !== 8 && i !== 9),
    rows.slice(0, -1),
  ]) {
    expect(parseSentence(sentence, { annotations }).incomplete).toBe(true);
  }
  const simple = {
    annotations: [
      ['subject', 'We'],
      ['predicate', 'left'],
    ],
  };
  expect(parseSentence('“We left!”', simple).incomplete).toBeUndefined();
});

test('分批到达只为新增片段描线，原主干保持终态', () => {
  const items = sentenceLayout(sampleAnalysis, false).spans.map((span) => ({
    span,
    boxes: [],
  }));
  const marks = markSequence(items, new Set(['1', '2', '3']));
  expect(
    marks.slice(0, 3).every((mark) => mark.start + strokeDuration <= 0),
  ).toBe(true);
  expect(marks[3].start).toBe(0);
});

test('分析按钮悬停时逐步向左展开，移出后恢复图标宽度', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    reducedMotion: false,
    clock: {},
    storage: providerStorageWithKeys(ready),
    network: { [route]: translation },
  });
  await app.type(input, sentence);
  await app.submit(input);
  await app.waitFor('label:分析原句');
  await app.clock!.pause();
  const closed = app.layout(action)!;
  await app.hover(action);
  await app.clock!.runFor(64);
  const middle = app.layout(action)!;
  await app.clock!.runFor(400);
  const expanded = app.layout(action)!;
  expect(middle.width).toBeGreaterThan(closed.width);
  expect(expanded.width).toBeGreaterThan(middle.width);
  expect(expanded.x + expanded.width).toBe(closed.x + closed.width);
  expect(app.shows('text:分析原句')).toBe(true);
  await app.hover(input);
  await app.clock!.runFor(400);
  expect(app.layout(action)!.width).toBe(closed.width);
});

test('尾包未到先显示主干和从句，停止后丢弃部分结果和迟到的响应', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
    storage: providerStorageWithKeys(ready),
    network: {
      [route]: ({ body }) =>
        body?.includes('SentenceAnalysis')
          ? {
              headers,
              body: chunk(firstPart),
              parts: [
                {
                  delay: 3000,
                  body: chunk(
                    ',' + JSON.stringify(rows.slice(1, 4)).slice(1, -1),
                  ),
                },
                {
                  delay: 3000,
                  body: plainTranslationBody(
                    ',' + JSON.stringify(rows.slice(4)).slice(1) + '}',
                  ),
                },
              ],
            }
          : translation,
    },
  });
  await app.type(input, sentence);
  await app.submit(input);
  await app.waitFor(action);
  for (const cancel of [true, false]) {
    await app.press(action);
    await app.waitFor('id:sentence-marks');
    expect(app.shows('label:停止分析')).toBe(true);
    expect(app.shows('id:sentence-label-4')).toBe(false);
    await app.clock!.runFor(3100);
    await app.waitFor('id:sentence-label-4');
    expect(app.shows('label:停止分析')).toBe(true);
    if (cancel) await app.press(action);
    await app.clock!.runFor(3100);
    if (!cancel) await app.waitFor('label:收起分析');
    expect(app.shows(result)).toBe(!cancel);
    expect(app.shows('text:原有译文')).toBe(true);
  }
});

test('尾包损坏保留已验证的标注和译文，用户可主动重试', async () => {
  let requests = 0;
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
    storage: providerStorageWithKeys(ready),
    network: {
      [route]: ({ body }) =>
        body?.includes('SentenceAnalysis')
          ? requests++
            ? analysis
            : {
                headers,
                body: chunk(firstPart),
                parts: [
                  { delay: 3000, body: plainTranslationBody('private-tail') },
                ],
              }
          : translation,
    },
  });
  await app.type(input, sentence);
  await app.submit(input);
  await app.waitFor(action);
  await app.press(action);
  await app.waitFor('id:sentence-marks');
  await app.clock!.runFor(3100);
  await app.waitFor('text:重新分析');
  expect(app.shows(result)).toBe(true);
  expect(app.shows('text:仅显示已匹配的部分标注')).toBe(true);
  expect(requests).toBe(1);
  expect(app.shows('text:原有译文')).toBe(true);
  expect(app.texts().join('')).not.toContain('private-tail');
  await app.press('text:重新分析');
  await app.waitFor('id:sentence-label-4');
  expect(requests).toBe(2);
  expect(app.shows('text:仅显示已匹配的部分标注')).toBe(false);
});

test('原文定位保留嵌套从句并区分角色，断句前后字符偏移不变', () => {
  for (const split of [true, false]) {
    const layout = sentenceLayout(sampleAnalysis, split);
    expect(layout.text.replaceAll('\n', ' ')).toBe(sentence);
    expect(layout.text.includes('\n')).toBe(split);
    expect(layout.at(106)?.type).toBe('connector');
    expect(layout.at(109)?.passive).toBe(true);
    expect(layout.at(109)?.parentId).toBe('14');
    expect(layout.at(110)?.text).toBe('implemented');
    for (const item of layout.spans)
      expect(sentence.slice(item.start, item.end)).toBe(item.text);
  }
});

test('按全文序号消歧，保留 UTF-16 偏移，拒绝歧义和词中片段', () => {
  const output = parseSentence('😀 she saw he said he saw he', {
    annotations: [
      ['subject', 'he', '#2'],
      ['object', 'he said he', 'clause'],
      ['object', 'he'],
      ['object', 'not found'],
      ['subject', 'he', '#1'],
    ],
  });
  expect(output.annotations.map((item) => item.start)).toEqual([19, 11, 11]);
  expect(output.annotations[0].parentId).toBe(output.annotations[1].id);
  expect(output.incomplete).toBe(true);
});

test('大小写可消歧，无法定位的先行词不影响从句和其它标注', () => {
  const result = parseSentence('He knew he was right.', {
    annotations: [
      ['subject', 'He'],
      ['predicate', 'knew'],
      ['object', 'he was right', 'clause', 'head=absent'],
      ['subject', 'he'],
      ['predicate', 'was'],
      ['complement', 'right'],
    ],
  });
  expect(result.annotations.map((item) => item.start)).toEqual([
    0, 3, 8, 8, 11, 15,
  ]);
  expect(result.annotations[2].target).toBeUndefined();
  expect(result.annotations[3].parentId).toBe(result.annotations[2].id);
  expect(spanTitle(result.annotations[2])).toBe('宾语从句');
  expect(result.incomplete).toBeUndefined();
});

test('同词兼任连接词和主语时可保留双重角色，条件从句展示省略与关联', () => {
  const amended = rows.map((row) => [...row]);
  amended[13][3] = 'label=条件';
  amended.splice(5, 0, ['subject', 'which']);
  const result = parseSentence(sentence, { annotations: amended });
  expect(result.incomplete).toBeUndefined();
  expect(
    result.annotations
      .filter((item) => item.text === 'which')
      .map((item) => item.type),
  ).toEqual(['connector', 'subject']);
  expect(spanTitle(result.annotations[14])).toBe('条件状语从句 · 省略');
  expect(result.annotations[11].target?.text).toBe('concerns');
});

test('空白、大小写、直弯引号和插入语逗号变化仍返回原文，缺词不猜', () => {
  const text = '😀 She’d   said, if asked, she would go.';
  const output = parseSentence(text, {
    annotations: [
      ['subject', "she'd"],
      ['predicate', 'SAID'],
      ['object', 'if asked she would go', 'clause'],
      ['adverbial', 'if asked', 'clause'],
      ['predicate', 'would go'],
      ['object', 'said she would go'],
    ],
  });
  expect(output.annotations.map((item) => item.text)).toEqual([
    'She’d',
    'said',
    'if asked, she would go',
    'if asked',
    'would go',
  ]);
  for (const item of output.annotations)
    expect(text.slice(item.start, item.end)).toBe(item.text);
  const normalized = parseSentence(sentence, {
    annotations: rows.map((row) => [
      row[0],
      row[1].replaceAll(',', '').replaceAll(' ', '  '),
      ...row.slice(2),
    ]),
  });
  expect(normalized).toEqual(sampleAnalysis);
});

test('拒绝空结果、无效行、冲突附加信息和超限输入', () => {
  for (const annotations of [
    [],
    [['bad', 'The committee']],
    [['subject', 1]],
    [['subject', 'The committee', 'extra']],
    [['subject', 'The committee', 'clause', 'gerund']],
    [['subject', 'The committee', '#0']],
    [['subject', 'The committee', 'note=' + 'x'.repeat(501)]],
    [['subject', 'The committee', 'label=a\nb']],
    Array(97).fill(rows[0]),
  ])
    expect(() => parseSentence(sentence, { annotations })).toThrow();
  expect(isSentenceInput('one\ntwo')).toBe(false);
  expect(isSentenceInput('x'.repeat(1201))).toBe(false);
});

test('先描主干，再按原文顺序圈注，重复宾语不重描，长句限时', () => {
  const items = sentenceLayout(sampleAnalysis, false).spans.map((span) => ({
    span,
    boxes: [],
  }));
  const marks = markSequence(items);
  const ids = marks.map((item) => item.span.id);
  expect(ids.slice(0, 5)).toEqual(['1', '2', '3', '4', '5']);
  expect(marks.some((item) => item.span.text === 'decision')).toBe(false);
  const long = markSequence(Array(96).fill(items[0]));
  expect(long.at(-1)!.start + strokeDuration <= markDuration + 0.001).toBe(
    true,
  );
  expect(marks[1].start > 0).toBe(true);
});

test('描线中切换主干和断句，旧动画不覆盖新布局', async () => {
  const app = await open('./fixtures/Sentence.tsx', {
    ...viewport,
    reducedMotion: false,
    clock: {},
  });
  await app.waitFor('id:sentence-marks');
  await app.press('text:只看主干');
  await app.clock!.runFor(2000);
  expect(app.shows('id:sentence-marks')).toBe(false);
  await app.press('text:断句');
  await app.press('text:只看主干');
  await app.waitFor('id:sentence-marks');
  await app.hover('id:sentence-label-4');
  await app.waitFor('text:→ decision');
});

test('原生句法视图可切换主干和断句、悬停关联先行词、点击查看省略还原', async () => {
  const app = await open('./fixtures/Sentence.tsx', viewport);
  await app.waitFor('id:sentence-label-4');
  await app.hover('id:sentence-label-4');
  await app.waitFor('text:→ decision');
  await app.hover('id:sentence-label-11');
  await app.waitFor('text:→ concerns');
  await app.press('id:sentence-label-14');
  await app.hover('text:断句');
  await app.waitFor('text:还原为 if the proposal is implemented hastily');
  await app.press('text:只看主干');
  expect(app.shows('id:sentence-label-14')).toBe(false);
  await app.press('text:只看主干');
  await app.press('text:断句');
  await app.setViewport(320, 800);
  await app.waitFor('id:sentence-label-14');
  await app.hover('id:sentence-label-14');
  await app.waitFor('text:还原为 if the proposal is implemented hastily');
});

test('单卡按提交时的原句和模型分析，不重复分类、不影响其他卡片，折叠后复用结果', async () => {
  const second = provider('second', '另一家', {
    baseUrl: 'https://other.example.com/v1',
  });
  const storage = providerStorageWithKeys(ready, second);
  const config = JSON.parse(storage['vadu.config']);
  config.settings.speechProvider = 'google';
  config.profiles[0].modelThinking = {
    [ready.model[0]]: 'high',
    [ready.model[1]]: 'low',
  };
  config.settings.utilityModel = { profileId: ready.id, model: ready.model[1] };
  config.settings.sentencePrompts = {
    activeId: 'custom',
    custom: [
      {
        id: 'custom',
        name: '精读',
        systemPrompt: '重点分析定语从句。',
        prompt: '原句 {{input}}',
      },
    ],
  };
  storage['vadu.config'] = JSON.stringify(config);
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage,
    network: {
      [`POST ${second.baseUrl}/chat/completions`]: {
        headers,
        body: plainTranslationBody('其他译文'),
      },
      [route]: ({ body }) =>
        JSON.parse(body!).model === ready.model[1]
          ? { headers, body: plainTranslationBody('{"action":"translate"}') }
          : JSON.parse(body!).response_format
            ? analysis
            : { headers, body: plainTranslationBody('原有译文') },
    },
  });
  await app.type(input, sentence);
  await app.submit(input);
  await app.waitFor(action);
  await app.waitUntil(() => app.enabled(input));
  await app.type(input, ' changed');
  expect(app.requests()).toHaveLength(3);
  await app.press(action);
  await app.waitFor(result);
  expect(app.shows('text:原有译文')).toBe(true);
  expect(app.shows('text:其他译文')).toBe(true);
  const request = JSON.parse(app.requests()[3].body!);
  expect(request.model).toBe('demo-model');
  expect(request.reasoning_effort).toBeUndefined();
  expect(request.enable_thinking).toBeUndefined();
  const [classifier, ...translations] = app
    .requests()
    .slice(0, 3)
    .map((r) => JSON.parse(r.body!));
  expect(classifier).toMatchObject({
    model: ready.model[1],
    reasoning_effort: 'low',
  });
  expect(translations.map((body) => body.reasoning_effort).sort()).toEqual([
    'high',
    'none',
  ]);
  expect(request.messages[0].content).toContain('重点分析定语从句。');
  expect(request.messages[1].content).toBe('原句 ' + sentence);
  const schema = request.response_format.json_schema.schema;
  expect(schema.required).toEqual(['annotations']);
  expect(schema.properties.annotations.items).toEqual({
    type: 'array',
    items: { type: 'string' },
  });
  expect(request.messages[0].content).toContain('head=news');
  expect(request.messages[0].content.includes('parentId')).toBe(false);
  await app.press('text:断句');
  await app.press(action);
  expect(app.shows(result)).toBe(false);
  await app.press(action);
  expect(app.shows(result)).toBe(true);
  expect(app.requests()).toHaveLength(4);
  await app.press('id:translation-result-ready >> label:复制译文');
  expect(app.clipboard()).toBe('原有译文');
  expect(app.enabled('label:朗读原句')).toBe(true);
});

test('原句朗读使用提交时的文本，排除行内标签和断句换行', async () => {
  const storage = providerStorageWithKeys(ready);
  const config = JSON.parse(storage['vadu.config']);
  config.settings.speechProvider = 'google';
  storage['vadu.config'] = JSON.stringify(config);
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage,
    network: {
      [route]: ({ body }) =>
        body?.includes('SentenceAnalysis') ? analysis : translation,
    },
  });
  await app.type(input, sentence);
  await app.submit(input);
  await app.waitFor(action);
  await app.type(input, ' changed');
  await app.press(action);
  await app.waitFor(result);
  await app.press('text:断句');
  await app.press('label:朗读原句');
  await app.waitFor('label:停止朗读原句');
  const audio = app
    .audio()
    .filter((item) => item.command === 'open')
    .at(-1)!;
  expect(new URL(audio.src).searchParams.get('q')).toBe(sentence);
});

test('隐藏浮窗继续分析，已关闭窗口的响应不会出现在新卡片上', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    ...viewport,
    host: {},
    clock: {},
    storage: providerStorageWithKeys(ready),
    network: {
      [route]: ({ body }) =>
        body?.includes('SentenceAnalysis')
          ? { ...analysis, delay: 2000 }
          : translation,
    },
  });
  await app.host.send('open-translate');
  await app.type(input, sentence);
  await app.submit(input);
  await app.waitFor(action);
  await app.press(action);
  await app.waitUntil(() => app.requests().length === 2);
  await app.host.send('hide-translate');
  await app.clock!.runFor(2500);
  await app.host.send('open-translate');
  await app.waitFor(result);
  await app.press('label:重新生成');
  await app.waitFor(action);
  await app.press(action);
  await app.waitUntil(() => app.requests().length === 4);
  await app.window('translate').pressClose();
  await app.host.send('open-translate');
  await app.clock!.runFor(2500);
  expect(app.shows(result)).toBe(false);
  expect(app.value(input)).toBe('');
});

test('标注出错时不泄露响应，保留译文，可重试并在拒绝 Schema 时只降级一次', async () => {
  let n = 0;
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: providerStorageWithKeys(ready),
    network: {
      [route]: () => {
        n++;
        if (n === 1) return translation;
        if (n === 2)
          return {
            headers,
            body: plainTranslationBody('{"annotations":"private-raw"}'),
          };
        if (n === 3)
          return {
            status: 400,
            body: {
              error: { message: "Unsupported parameter: 'response_format'" },
            },
          };
        return analysis;
      },
    },
  });
  await app.type(input, sentence);
  await app.submit(input);
  await app.waitFor(action);
  await app.press(action);
  await app.waitFor('label:重新分析');
  expect(app.texts().join('')).not.toContain('private-raw');
  expect(app.shows('text:原有译文')).toBe(true);
  await app.press(action);
  await app.waitFor(result);
  expect(app.requests()).toHaveLength(4);
  const requests = app.requests().map((r) => JSON.parse(r.body!));
  expect(requests[2].messages).toEqual(requests[3].messages);
  expect(requests[3].response_format).toBeUndefined();
});

test('停止分析、换模型和清空原文丢弃在途标注，分析期间仍可操作译文', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
    storage: providerStorageWithKeys(ready),
    network: {
      [route]: ({ body }) =>
        body?.includes('SentenceAnalysis')
          ? { ...analysis, delay: 2000 }
          : translation,
    },
  });
  await app.type(input, sentence);
  await app.submit(input);
  await app.waitFor(action);
  for (const stop of [action, 'id:translation-model-ready', 'label:清空原文']) {
    const count = app.requests().length;
    await app.press(action);
    await app.waitUntil(() => app.requests().length > count);
    await app.waitFor('label:停止分析');
    expect(app.shows('text:正在分析原句…')).toBe(true);
    expect(app.enabled(input)).toBe(true);
    await app.press(stop);
    if (stop === 'id:translation-model-ready')
      await app.press('text:next-model');
    await app.wait(2500);
    expect(app.shows(result)).toBe(false);
    if (stop !== 'label:清空原文') await app.waitFor('text:原有译文');
  }
});

for (const api of llmResponses) {
  const stream = (value: string) =>
    (api.deltas + api.end)
      .replaceAll('"第一段译文"', JSON.stringify(value))
      .replaceAll('"第一段"', JSON.stringify(value.slice(0, 8)))
      .replaceAll('"译文"', JSON.stringify(value.slice(8)));
  test(`${api.title} 分段接收句法标注`, async () => {
    let n = 0;
    const app = await open('./fixtures/Translate.tsx', {
      ...viewport,
      storage: providerStorageWithKeys(
        provider('ready', '服务商', { protocol: api.protocol }),
      ),
      network: {
        [api.completionRoute]: () => ({
          headers,
          body: stream(n++ ? json : '{"result":"译文"}'),
        }),
      },
    });
    await app.type(input, sentence);
    await app.submit(input);
    await app.waitFor(action);
    await app.press(action);
    await app.waitFor(result);
    const body = JSON.parse(app.requests()[1].body!);
    const format =
      api.protocol === 'responses'
        ? body.text.format
        : body.output_config.format;
    expect(format.schema.required).toEqual(['annotations']);
    expect(app.requests()).toHaveLength(2);
  });
}
