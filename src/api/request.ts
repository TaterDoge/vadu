import type { FetchHead, FetchRequest } from 'vadu-llm';

import { parameterRejection } from './schema-rejection';

type ResponseMode = 'json' | 'stream' | 'schema-stream';

const jsonLimit = 1024 * 1024;
const responseDeadline = 25_000;

export class ProviderRequestError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
  }
}

function invalidResponse() {
  return new ProviderRequestError(
    'NETWORK',
    '服务商返回的响应格式无效或不完整。',
  );
}

function checkStatus(response: Response) {
  if (
    response.redirected ||
    (response.status >= 300 && response.status < 400)
  ) {
    throw new ProviderRequestError(
      'PERMISSION_DENIED',
      '接口发生重定向，请保存实际的 Base URL。',
    );
  }
  if (response.ok) return;
  switch (response.status) {
    case 401:
    case 403:
      throw new ProviderRequestError(
        'AUTH_FAILED',
        '服务商拒绝访问，请检查 API Key 和权限。',
      );
    case 429:
      throw new ProviderRequestError(
        'RATE_LIMITED',
        '服务商限流或额度不足，请稍后重试。',
        true,
      );
    case 404:
      throw new ProviderRequestError(
        'INVALID_CONFIG',
        '服务商接口或模型不存在，请检查 Base URL 和模型 ID。',
      );
    default:
      if (response.status >= 500) {
        throw new ProviderRequestError(
          'NETWORK',
          '服务商暂时不可用，请稍后重试。',
          true,
        );
      }
      throw new ProviderRequestError(
        'INVALID_CONFIG',
        '服务商拒绝请求，请检查模型和高级选项。',
      );
  }
}

async function openResponse(
  request: FetchRequest,
  customHeaders: string,
  mode: ResponseMode,
  signal: AbortSignal,
) {
  const streaming = mode !== 'json';
  const headers = new Headers(JSON.parse(customHeaders || '{}'));
  for (const { name, value } of request.headers) {
    headers.set(name, value);
  }
  headers.set('Accept', streaming ? 'text/event-stream' : 'application/json');
  const response = await fetch(request.url, {
    method: request.method,
    headers,
    body: request.body ?? undefined,
    signal,
    redirect: 'manual',
    credentials: 'omit',
  });
  const rejected =
    !response.ok && request.body
      ? await parameterRejection(response, request.body)
      : undefined;
  if (rejected === 'thinking') {
    throw new ProviderRequestError(
      'INVALID_CONFIG',
      '接口拒绝了思考参数。请在服务商高级选项中检查手填参数，或为该模型选择单一格式或「不添加参数」。',
    );
  }
  if (mode === 'schema-stream' && rejected === 'schema') {
    throw new ProviderRequestError(
      'UNSUPPORTED_OUTPUT_SCHEMA',
      '服务商不支持结构化输出。',
    );
  }
  checkStatus(response);
  const contentType = response.headers.get('content-type');
  if (
    !response.body ||
    (streaming &&
      contentType?.split(';')[0].trim().toLowerCase() !== 'text/event-stream')
  ) {
    throw invalidResponse();
  }
  return {
    head: { status: response.status, contentType },
    reader: response.body.getReader(),
  };
}

export async function withProviderFetch<T>(
  customHeaders: string,
  cancellation: AbortSignal | undefined,
  run: (
    open: (request: FetchRequest) => Promise<FetchHead>,
    read: () => Promise<Uint8Array | null>,
  ) => Promise<T>,
  mode: ResponseMode = 'json',
): Promise<T> {
  const streaming = mode !== 'json';
  const controller = new AbortController();
  const signal = cancellation
    ? AbortSignal.any([cancellation, controller.signal])
    : controller.signal;
  signal.throwIfAborted();
  const timeoutError = new ProviderRequestError(
    'TIMEOUT',
    '服务商响应超时，请重试。',
    true,
  );
  const expire = () => controller.abort(timeoutError);
  const deadline = setTimeout(expire, streaming ? 120_000 : responseDeadline);
  const limit = streaming ? 2 * jsonLimit : jsonLimit;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let size = 0;
  let failure: ProviderRequestError | undefined;

  // NSH 回调只传输字节。由外层恢复安全的错误文案，避免暴露上游内容。
  const runFetch = async <R>(action: () => Promise<R>): Promise<R> => {
    const idle = streaming ? setTimeout(expire, responseDeadline) : undefined;
    try {
      signal.throwIfAborted();
      const result = await action();
      signal.throwIfAborted();
      return result;
    } catch (cause) {
      failure =
        controller.signal.reason === timeoutError
          ? timeoutError
          : cause instanceof ProviderRequestError
            ? cause
            : new ProviderRequestError(
                'NETWORK',
                '无法完成服务商请求，请检查地址和网络。',
                true,
              );
      throw failure;
    } finally {
      clearTimeout(idle);
    }
  };

  function open(request: FetchRequest) {
    return runFetch(async () => {
      const response = await openResponse(request, customHeaders, mode, signal);
      reader = response.reader;
      return response.head;
    });
  }

  function read() {
    return runFetch(async () => {
      if (!reader) return null;
      const { done, value } = await reader.read();
      if (done) {
        reader.releaseLock();
        reader = undefined;
        return null;
      }
      size += value.byteLength;
      if (size > limit) throw invalidResponse();
      return value;
    });
  }

  try {
    const result = await run(open, read);
    signal.throwIfAborted();
    return result;
  } catch (cause) {
    signal.throwIfAborted();
    if (failure) throw failure;
    if (
      cause instanceof Error &&
      'code' in cause &&
      typeof cause.code === 'string'
    ) {
      throw new ProviderRequestError(cause.code, cause.message);
    }
    throw invalidResponse();
  } finally {
    clearTimeout(deadline);
    controller.abort();
    reader?.releaseLock();
  }
}
