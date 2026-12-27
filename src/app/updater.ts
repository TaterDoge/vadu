import { cleanup } from 'nsh';
import { shellInfo } from 'nsh/updater';

import { Settings } from '../feature/settings';
import { appStorage } from '../feature/storage';
import { updater } from '../feature/updater';

const scheduleKey = 'vadu.updater.schedule';
const minute = 60000;
const retries = [5, 15, 30, 60];
type Trigger = 'startup' | 'settings' | 'timer';
type Schedule = {
  lastSuccessAt: number;
  lastAttemptAt: number;
  failures: number;
};
const initial: Schedule = { lastSuccessAt: 0, lastAttemptAt: 0, failures: 0 };

export function isDue(
  state: Schedule,
  trigger: Trigger,
  interval: number,
  now: number,
) {
  if (trigger !== 'timer') return true;
  if (now < state.lastAttemptAt || !state.lastAttemptAt) return true;
  if (state.failures)
    return now - state.lastAttemptAt >= retries[state.failures - 1] * minute;
  return now - state.lastSuccessAt >= interval * minute;
}

export function afterCheck(
  state: Schedule,
  success: boolean,
  now: number,
): Schedule {
  return {
    lastSuccessAt: success ? now : state.lastSuccessAt,
    lastAttemptAt: now,
    failures: success ? 0 : Math.min(state.failures + 1, retries.length),
  };
}

async function loadSchedule(): Promise<Schedule> {
  try {
    const state = JSON.parse((await appStorage.getItem(scheduleKey)) ?? 'null');
    if (
      state &&
      [state.lastSuccessAt, state.lastAttemptAt, state.failures].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ) &&
      state.failures <= retries.length
    )
      return state;
  } catch {
    /* 调度记录不可用时允许重新检查。 */
  }
  return initial;
}

let schedule: Schedule | undefined;
let ready: Promise<void> | undefined;

async function check(trigger?: Trigger) {
  if (ready) await ready;
  if (trigger) {
    const prefs = Settings.current()?.updater;
    if (
      !schedule ||
      !prefs?.autoCheck ||
      !isDue(schedule, trigger, prefs.intervalMinutes, Date.now())
    )
      return;
  }
  const success = await updater.check(!!trigger);
  if (success === undefined || !schedule) return;
  schedule = afterCheck(schedule, success, Date.now());
  await appStorage
    .setItem(scheduleKey, JSON.stringify(schedule))
    .catch(() => {});
}

export const checkManually = () => check();
export const checkOnSettingsFocus = () => check('settings');

export function setupUpdater(settings: Promise<unknown>) {
  if (!shellInfo().version) return;
  let stopped = false;
  ready = Promise.all([loadSchedule(), settings.catch(() => {})]).then(
    ([state]) => {
      if (!stopped) schedule = state;
    },
  );
  void check('startup');
  let timer = setTimeout(tick, minute);
  function tick() {
    void check('timer');
    timer = setTimeout(tick, minute);
  }
  cleanup(() => {
    stopped = true;
    clearTimeout(timer);
    ready = undefined;
    schedule = undefined;
  });
}
