import { isRecord } from '../../lib/utils/record';
import { invalidConfig } from './validation';

export const intervals = [30, 60, 360, 1440];
export const defaultUpdater = {
  autoCheck: true,
  intervalMinutes: 1440,
  autoDownload: true,
  skippedVersion: '',
};
export type UpdatePreferences = typeof defaultUpdater;

export function decodeUpdater(raw: unknown): UpdatePreferences {
  if (!isRecord(raw)) throw invalidConfig();
  const { autoCheck, intervalMinutes, autoDownload, skippedVersion } = raw;
  if (
    typeof autoCheck !== 'boolean' ||
    typeof autoDownload !== 'boolean' ||
    typeof intervalMinutes !== 'number' ||
    !intervals.includes(intervalMinutes) ||
    typeof skippedVersion !== 'string' ||
    skippedVersion.length > 128
  )
    throw invalidConfig();
  return { autoCheck, intervalMinutes, autoDownload, skippedVersion };
}
