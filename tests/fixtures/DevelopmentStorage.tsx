import process from 'process';

import { appInfo, mount, signal, Text } from 'nsh';

import { storageFor } from '../../src/feature/storage';

async function verify() {
  const dir = process.dataDir;
  const id = dir?.split(/[\\/]/).pop() ?? appInfo().id;
  const release = storageFor({ development: false, id }, dir);
  const dev = () => storageFor({ development: true, id }, dir);
  const config = 'vadu.config';
  const key = 'vadu.secret.same';
  if (!dir) {
    // 无界面引擎没有磁盘目录，验证默认应用目录选择独立存储。
    const path = '/data/io.github.taterdoge.vadu';
    return (
      storageFor(
        { development: true, id: 'io.github.taterdoge.vadu' },
        path,
      ) !== release
    );
  }
  const storage = dev();
  if (
    (await storage.getItem(config)) !== null ||
    (await storage.getItem(key)) !== null
  )
    return false;
  await Promise.all([
    storage.setItem(config, 'dev'),
    storage.setItem(key, 'test'),
  ]);
  const reopened = dev();
  if ((await reopened.getItem(key)) !== 'test') return false;
  await reopened.removeItem(key);
  return (
    (await dev().getItem(config)) === 'dev' &&
    (await dev().getItem(key)) === null
  );
}

function DevelopmentStorage() {
  const status = signal('检查中');
  void verify().then(
    (ok) => status.set(ok ? '已隔离' : '失败'),
    (error) => status.set(String(error)),
  );
  return <Text>{status()}</Text>;
}

mount(DevelopmentStorage);
