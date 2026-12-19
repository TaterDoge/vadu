import { isRecord } from '../lib/utils/record';

const formatParameter =
  /^(?:response_format(?:\.type|\.json_schema)?|text\.format(?:\.type)?|output_config(?:\.format(?:\.type)?)?|json_schema)$/i;
const unsupportedCode =
  /^(?:unsupported_(?:parameter|value)|unknown_parameter|unrecognized_parameter|extra_forbidden)$/i;

function rejectsFormat(message: string) {
  const text = message
    .toLowerCase()
    .replace(/["'`]/g, '')
    .replace(/:/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(
      /\b(?:response_format|text\.format|output_config(?:\.format)?|json[ _]schema|structured outputs?)\b/g,
      'FORMAT',
    );
  if (/FORMAT (?:keyword|property|constraint)\b/.test(text)) return false;
  return (
    /FORMAT(?:\.type)?(?: of type FORMAT)?(?: is| are)? (?:not supported|unsupported|not allowed|not permitted|not available|not enabled)\b/.test(
      text,
    ) ||
    /\b(?:unsupported|unknown|unexpected|unrecognized|not support|doesnt support)(?: request)?(?: parameter| field| argument| value)?(?: supplied)? FORMAT(?:\.type)?(?!\w|\.\w)/.test(
      text,
    ) ||
    /FORMAT (?:extra inputs are not permitted|extra fields not permitted)/.test(
      text,
    ) ||
    /不支持(?:参数)?[： ]*FORMAT|FORMAT *(?:参数)? *(?:暂时|暂)?不支持/.test(
      text,
    )
  );
}

function rejectsParameter(error: unknown): boolean {
  if (typeof error === 'string') return rejectsFormat(error);
  if (!isRecord(error)) return false;
  if (error.code === 'invalid_json_schema') return false;
  const param = Array.isArray(error.loc)
    ? error.loc.slice(1).join('.')
    : error.param;
  if (typeof param === 'string' && param) {
    if (!formatParameter.test(param)) return false;
    const code = error.code ?? error.type;
    if (typeof code === 'string' && unsupportedCode.test(code)) return true;
  }
  const message = error.message ?? error.msg;
  return typeof message === 'string' && rejectsFormat(message);
}

export async function rejectsOutputSchema(response: Response) {
  if (
    response.redirected ||
    (response.status !== 400 && response.status !== 422) ||
    !response.body
  )
    return false;
  // 只在本地识别有限长度的参数错误，避免上游正文进入原生回调和错误消息。
  const reader = response.body.getReader();
  const bytes = new Uint8Array(8192);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > bytes.length) return false;
      bytes.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  const text = new TextDecoder().decode(bytes.subarray(0, size)).trim();
  if (!text.startsWith('{')) return rejectsFormat(text);
  try {
    const body: unknown = JSON.parse(text);
    if (!isRecord(body)) return false;
    if (Array.isArray(body.detail)) {
      return body.detail.length > 0 && body.detail.every(rejectsParameter);
    }
    return rejectsParameter(body.error ?? body.detail ?? body);
  } catch {
    return false;
  }
}
