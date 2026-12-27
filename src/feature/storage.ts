import { randomUUID } from 'crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'fs/promises';
import process from 'process';

import { appInfo, Storage } from 'nsh';

import { isRecord } from '../lib/utils/record';

type AppStorage = Pick<typeof Storage, 'getItem' | 'setItem' | 'removeItem'>;

// 开发宿主和安装版可能同时运行。NSH 会回写整个存储文件，仅区分键名仍可能覆盖对方的修改。
function developmentStorage(dir: string): AppStorage {
  const path = `${dir}/storage.json`;
  async function read(): Promise<Record<string, string>> {
    let text: string;
    try {
      text = await readFile(path, 'utf8');
    } catch (error) {
      if (isRecord(error) && error.code === 'ENOENT') return {};
      throw error;
    }
    const data = JSON.parse(text);
    if (
      !isRecord(data) ||
      Object.values(data).some((v) => typeof v !== 'string')
    ) {
      throw new Error('开发配置文件损坏。');
    }
    return data as Record<string, string>;
  }

  // 权限记录和服务商配置可能并发提交，串行执行读改写。
  let pending = Promise.resolve();
  function update(key: string, value: string | null) {
    const result = pending.then(async () => {
      const data = await read();
      if (value === null) delete data[key];
      else data[key] = value;
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const temp = `${dir}/${randomUUID()}.tmp`;
      try {
        await writeFile(temp, JSON.stringify(data));
        await rename(temp, path);
      } catch (error) {
        await unlink(temp).catch(() => {});
        throw error;
      }
    });
    pending = result.catch(() => {});
    return result;
  }
  return {
    getItem: (key) => pending.then(async () => (await read())[key] ?? null),
    setItem: update,
    removeItem: (key) => update(key, null),
  };
}

export function storageFor(
  { development, id }: Pick<ReturnType<typeof appInfo>, 'development' | 'id'>,
  dir: string | null,
): AppStorage {
  // nsh test 使用内存或独立临时目录，仅默认应用目录会与安装版重叠。
  if (development && id && dir && dir.split(/[\\/]/).pop() === id) {
    return developmentStorage(`${dir}/development`);
  }
  return Storage;
}

export const appStorage = storageFor(appInfo(), process.dataDir);
