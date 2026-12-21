import type { App } from 'nsh/test';

export async function reopenSettings(app: App) {
  await app.host.send('open-settings');
  await app.waitUntil(
    () => app.shows('id:settings-sidebar') || app.shows('id:onboarding'),
  );
  if (app.shows('id:onboarding')) {
    await app.press('id:onboarding-skip');
    await app.waitFor('id:settings-sidebar');
  }
}
