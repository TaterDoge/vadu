const baseUrl = 'https://example.com/v1';

export function translationBody(result: string) {
  return plainTranslationBody(JSON.stringify({ result }));
}

export function plainTranslationBody(content: string) {
  return `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`;
}

function sse(...events: { type: string; [name: string]: unknown }[]) {
  return events
    .map(
      (event) =>
        `event: ${event.type}
data: ${JSON.stringify(event)}

`,
    )
    .join('');
}

const openai = {
  id: 'resp_test',
  object: 'response',
  status: 'completed',
  model: 'demo-model',
  output: [
    {
      type: 'message',
      id: 'msg_test',
      role: 'assistant',
      status: 'completed',
      content: [{ type: 'output_text', text: '第一段译文', annotations: [] }],
    },
  ],
};

const anthropic = {
  id: 'msg_test',
  type: 'message',
  role: 'assistant',
  model: 'demo-model',
  content: [{ type: 'text', text: '第一段译文' }],
  stop_reason: 'end_turn',
  stop_sequence: null,
  usage: { input_tokens: 6, output_tokens: 3 },
};

export const llmResponses = [
  {
    protocol: 'responses',
    title: 'Responses (/responses)',
    modelsUrl: `${baseUrl}/models`,
    completionRoute: `POST ${baseUrl}/responses`,
    auth: { authorization: 'Bearer fake-provider-key' },
    models: { data: [{ id: 'demo-model' }] },
    completion: openai,
    deltas: sse(
      {
        type: 'response.output_item.added',
        output_index: 0,
        item: { ...openai.output[0], content: [], status: 'in_progress' },
      },
      {
        type: 'response.output_text.delta',
        output_index: 0,
        content_index: 0,
        delta: '第一段',
      },
      {
        type: 'response.output_text.delta',
        output_index: 0,
        content_index: 0,
        delta: '译文',
      },
    ),
    end: sse({ type: 'response.completed', response: openai }),
    error: sse({
      type: 'response.failed',
      response: {
        ...openai,
        status: 'failed',
        error: { code: 'server_error', message: 'upstream-private' },
      },
    }),
  },
  {
    protocol: 'anthropic-messages',
    title: 'Anthropic Messages (/v1/messages)',
    modelsUrl: `${baseUrl}/models`,
    completionRoute: `POST ${baseUrl}/messages`,
    auth: {
      'x-api-key': 'fake-provider-key',
      'anthropic-version': '2023-06-01',
    },
    models: {
      data: [{ type: 'model', id: 'demo-model', display_name: 'Demo' }],
      has_more: false,
    },
    completion: anthropic,
    deltas: sse(
      {
        type: 'message_start',
        message: { ...anthropic, content: [], stop_reason: null },
      },
      {
        type: 'content_block_start',
        index: 0,
        content_block: { type: 'text', text: '' },
      },
      {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'text_delta', text: '第一段' },
      },
      {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'text_delta', text: '译文' },
      },
      { type: 'content_block_stop', index: 0 },
    ),
    end: sse(
      {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn' },
        usage: { output_tokens: 3 },
      },
      { type: 'message_stop' },
    ),
    error: sse({
      type: 'error',
      error: { type: 'overloaded_error', message: 'upstream-private' },
    }),
  },
] as const;
