import { Buffer } from 'buffer';

import { isRecord } from '../../../lib/utils/record';
import { appStorage } from '../../storage';
import { normalizeBaseUrl } from '../providers/config';
import { invalidConfig, SettingsError } from '../validation';
import { checkSize } from './commands';

export type WebDav = { directory: string; username: string; password: string };

// 独立于 vadu.config 和服务商密钥，备份与恢复均不包含该记录。
const connectionKey = 'vadu.webdav';

export async function readWebDav(): Promise<WebDav | null> {
  const raw = await appStorage.getItem(connectionKey);
  if (raw === null) return null;
  const data: unknown = JSON.parse(raw);
  if (isRecord(data)) {
    const { directory, username, password } = data;
    if (
      typeof directory === 'string' &&
      typeof username === 'string' &&
      typeof password === 'string'
    )
      return { directory, username, password };
  }
  throw invalidConfig('无法读取本机 WebDAV 登录信息，请重新填写。');
}

export function saveWebDav(connection: WebDav) {
  return appStorage.setItem(connectionKey, JSON.stringify(connection));
}

async function readBody(response: Response) {
  checkSize(Number(response.headers.get('content-length')));
  const reader = response.body?.getReader();
  if (!reader) throw invalidConfig('WebDAV 备份为空。');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let json = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return json + decoder.decode();
      bytes += value.length;
      checkSize(bytes);
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function transferBackup(
  { directory, username, password }: WebDav,
  signal: AbortSignal,
  json?: string,
) {
  const url = normalizeBaseUrl(directory.trim());
  if (
    url.protocol !== 'https:' &&
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  )
    throw invalidConfig('请使用 HTTPS 连接 WebDAV。');
  url.pathname = url.pathname.replace(/\/+$/, '') + '/vadu-backup.json';
  if (!username || /[:\r\n]/.test(username) || !password)
    throw invalidConfig('请填写有效的 WebDAV 用户名和密码。');
  const headers = {
    Authorization:
      'Basic ' + Buffer.from(username + ':' + password).toString('base64'),
    'Content-Type': 'application/json; charset=utf-8',
  };
  let response: Response | undefined;
  try {
    response = await fetch(url.href, {
      method: json === undefined ? 'GET' : 'PUT',
      headers,
      body: json,
      redirect: 'manual',
      signal,
    });
    if (response.status === 401 || response.status === 403)
      throw invalidConfig('WebDAV 拒绝访问，请检查账号、密码和目录权限。');
    if (response.status === 404 || response.status === 409)
      throw invalidConfig('找不到 WebDAV 目录或备份文件。');
    if (json === undefined && response.status === 200)
      return await readBody(response);
    if (json !== undefined && [200, 201, 204].includes(response.status))
      return null;
    throw invalidConfig(
      `WebDAV 请求失败（HTTP ${response.status}），请检查目录地址。`,
    );
  } catch (error) {
    if (error instanceof SettingsError) throw error;
    throw new SettingsError(
      'WEBDAV_FAILED',
      signal.aborted
        ? 'WebDAV 请求已取消或超时。'
        : '无法完成 WebDAV 请求，请检查网络和服务器地址。',
    );
  } finally {
    await response?.body?.cancel().catch(() => {});
  }
}
