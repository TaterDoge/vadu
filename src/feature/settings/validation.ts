export class SettingsError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function hasFields(
  value: unknown,
  fields: string[],
): value is Record<string, unknown> {
  return (
    isRecord(value) &&
    Object.keys(value).length === fields.length &&
    fields.every((field) => Object.hasOwn(value, field))
  );
}

export function invalidConfig(
  message = '配置格式损坏或不受支持，原配置已保留，未覆盖。',
) {
  return new SettingsError('INVALID_CONFIG', message);
}

export function decodeOption<T extends string>(
  value: unknown,
  options: readonly { value: T }[],
  message = '配置格式损坏或不受支持，原配置已保留，未覆盖。',
): T {
  const option = options.find((item) => item.value === value);
  if (!option) throw invalidConfig(message);
  return option.value;
}

// 配置错误给用户看原文，其他异常只给兜底文案，避免泄露内部细节。
export function settingsErrorMessage(cause: unknown, fallback: string) {
  return cause instanceof SettingsError ? cause.message : fallback;
}
