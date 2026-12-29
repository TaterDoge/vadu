import { isRecord } from '../lib/utils/record';

type Rejection = 'schema' | 'thinking' | undefined;
const formatParameter =
  /^(?:response_format(?:\.type|\.json_schema)?|text\.format(?:\.type)?|output_config\.format(?:\.type)?|json_schema)$/i;
const thinkingParameter =
  /^(?:output_config\.effort|thinking(?:\.type)?|reasoning(?:\.effort|\.enabled)?|reasoning_effort|enable_thinking|chat_template_kwargs(?:\.enable_thinking)?)$/i;
const unsupportedCode =
  /^(?:unsupported_(?:parameter|value)|unknown_parameter|unrecognized_parameter|extra_forbidden)$/i;

function rejectsField(text: string) {
  if (/FIELD (?:keyword|property|constraint)\b/.test(text)) return false;
  return (
    /FIELD(?: of type FIELD)?(?: is| are)? (?:not supported|unsupported|not allowed|not permitted|not available|not enabled)\b/.test(
      text,
    ) ||
    /\b(?:unsupported|unknown|unexpected|unrecognized|not support|doesnt support)(?: request)?(?: parameter| field| argument| value)?(?: supplied)? FIELD/.test(
      text,
    ) ||
    /FIELD (?:extra inputs are not permitted|extra fields not permitted)/.test(
      text,
    ) ||
    /不支持(?:参数)?[： ]*FIELD|FIELD *(?:参数)? *(?:暂时|暂)?不支持/.test(text)
  );
}

function rejection(error: unknown, formatOnly: boolean): Rejection {
  const detail = typeof error === 'string' ? { message: error } : error;
  if (!isRecord(detail) || detail.code === 'invalid_json_schema') return;
  const param = Array.isArray(detail.loc)
    ? detail.loc.slice(1).join('.')
    : detail.param;
  const message = detail.message ?? detail.msg;
  const text =
    typeof message === 'string'
      ? message
          .toLowerCase()
          .replace(/["'`]/g, '')
          .replace(/:/g, ' ')
          .replace(/\s+/g, ' ')
      : '';
  const code = detail.code ?? detail.type;
  const unsupported = typeof code === 'string' && unsupportedCode.test(code);
  if (typeof param === 'string' && param) {
    if (thinkingParameter.test(param))
      return unsupported ||
        text.includes('不支持') ||
        /unsupported|not supported/.test(text)
        ? 'thinking'
        : undefined;
    if (
      !formatParameter.test(param) &&
      !(formatOnly && param.toLowerCase() === 'output_config')
    )
      return;
    if (unsupported) return 'schema';
  }
  const thinking = text.replace(
    /\b(?:output_config\.effort|thinking(?:\.type)?|reasoning(?:\.effort|\.enabled)?|reasoning_effort|enable_thinking|chat_template_kwargs(?:\.enable_thinking)?)\b(?!\.\w)/g,
    'FIELD',
  );
  if (rejectsField(thinking)) return 'thinking';
  const format = text.replace(
    /\b(?:response_format(?:\.type|\.json_schema)?|text\.format(?:\.type)?|output_config\.format(?:\.type)?|json[ _]schema|structured outputs?)\b(?!\.\w)/g,
    'FIELD',
  );
  if (
    rejectsField(
      formatOnly
        ? format.replace(/\boutput_config\b(?!\.\w)/g, 'FIELD')
        : format,
    )
  )
    return 'schema';
}

export async function parameterRejection(
  response: Response,
  requestBody: string,
): Promise<Rejection> {
  if (
    response.redirected ||
    (response.status !== 400 && response.status !== 422) ||
    !response.body
  )
    return;
  // 只在本地识别有限长度的参数错误，避免上游正文进入原生回调和错误消息。
  const reader = response.body.getReader();
  const bytes = new Uint8Array(8192);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > bytes.length) return;
      bytes.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  const text = new TextDecoder().decode(bytes.subarray(0, size)).trim();
  try {
    // 只有去掉格式就能移除整个父字段时，才按父字段拒绝降级。
    const output =
      text.includes('output_config') && JSON.parse(requestBody).output_config;
    const formatOnly =
      isRecord(output) &&
      Object.hasOwn(output, 'format') &&
      Object.keys(output).length === 1;
    if (!text.startsWith('{')) return rejection(text, formatOnly);
    const body: unknown = JSON.parse(text);
    if (!isRecord(body)) return;
    if (!Array.isArray(body.detail))
      return rejection(body.error ?? body.detail ?? body, formatOnly);
    const errors = body.detail.map((item) => rejection(item, formatOnly));
    if (errors.includes('thinking')) return 'thinking';
    if (errors.length && errors.every((kind) => kind === 'schema'))
      return 'schema';
  } catch {
    return;
  }
}
