import { expect, open, test } from 'nsh/test';

import { reopenSettings } from './fixtures/reopen-settings';

test('启动不显示设置窗口，重新打开或托盘聚焦后保留分类', async () => {
  const app = await open('../App.tsx', {
    width: 1200,
    height: 800,
    platform: 'macos',
    host: {},
  });
  const main = app.window('main');

  expect(main.state()).toBeNull();

  await reopenSettings(app);
  expect(main.state()).toMatchObject({ visible: true, focused: true });
  await app.press('id:settings-appearance');

  for (let round = 0; round < 2; round += 1) {
    await main.pressClose();
    expect(main.state()).toMatchObject({ visible: false });
    await reopenSettings(app);
    expect(main.state()).toMatchObject({ visible: true, focused: true });
    expect(app.count('label:外观')).toBe(2);
  }
});
