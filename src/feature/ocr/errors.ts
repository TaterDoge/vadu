import { Notifications } from 'nsh';

/** 失败通知固定 ID：重复失败只替换同一条通知。 */
const OCR_NOTIFICATION_ID = 'vadu-ocr-failure';
const NOTIFICATION_TITLE = 'OCR 识别失败';

const safeBodies: Record<string, string> = {
  ERR_VADU_OCR_CAPTURE_PERMISSION: '需要屏幕录制权限才能框选截图。',
  ERR_VADU_OCR_CAPTURE_INVALID_REGION: '选区无效，请重新框选。',
  ERR_VADU_OCR_CAPTURE_OUT_OF_BOUNDS: '选区超出屏幕范围，请重新框选。',
  ERR_VADU_OCR_CAPTURE_TOO_LARGE: '选区过大，请缩小范围后重试。',
  ERR_VADU_OCR_DISPLAY_MISMATCH:
    '截图与显示器布局不一致，请等待屏幕或缩放设置稳定后重试。',
  ERR_VADU_OCR_CAPTURE_FAILED: '截图失败，请重试。',
  ERR_VADU_OCR_MODEL_CACHE: '模型缓存不可用，请重试。',
  ERR_VADU_OCR_MODELS_UNAVAILABLE: '模型不可用，请检查网络或稍后重试。',
  ERR_VADU_OCR_INVALID_IMAGE: '截图内容无效，请重新框选。',
  ERR_VADU_OCR_INFERENCE_FAILED: '本机识别失败，请重试。',
  ERR_VADU_OCR_EMPTY: '没有识别到文字，请重新框选。',
  ERR_VADU_OCR_CLIPBOARD: '无法写入剪贴板，请重试。',
  ERR_VADU_OCR_CONFIG: '识别配置不可用，请检查设置。',
};

const FALLBACK_BODY = '识别未完成，请重试。';

/** 只保留稳定错误码，丢弃库错误正文、路径、截图与识别文本。 */
export function ocrErrorCode(cause: unknown): string {
  if (cause && typeof cause === 'object' && 'code' in cause) {
    const code = String(cause.code);
    if (Object.hasOwn(safeBodies, code)) return code;
  }
  return 'ERR_VADU_OCR_UNKNOWN';
}

/** 系统未接收通知时，只将安全文案交给应用内提示。 */
export async function notifyOcrFailure(cause: unknown): Promise<string | null> {
  const body = safeBodies[ocrErrorCode(cause)] ?? FALLBACK_BODY;
  try {
    const shown = await Notifications.show({
      id: OCR_NOTIFICATION_ID,
      title: NOTIFICATION_TITLE,
      body,
      silent: true,
    });
    return shown ? null : body;
  } catch {
    return body;
  }
}
