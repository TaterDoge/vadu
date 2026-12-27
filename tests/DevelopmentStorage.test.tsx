import { expect, open, test } from 'nsh/test';

test('开发宿主独立保存配置和同名服务商凭据，删除不影响安装版', async () => {
  const storage = { 'vadu.config': 'release', 'vadu.secret.same': 'original' };
  const app = await open('./fixtures/DevelopmentStorage.tsx', {
    platform: 'macos',
    storage,
  });
  await app.waitFor('text:已隔离');
  expect(app.storage()).toEqual(storage);
});
