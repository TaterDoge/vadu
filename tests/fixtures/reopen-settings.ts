import type { App } from 'nsh/test';

export async function reopenSettings(app: App) {
  await app.reopen();
  await app.waitFor('id:settings-sidebar');
}
