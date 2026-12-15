import { signal } from 'nsh';

export const shortcutRecording = signal(false);
export const shortcutStatus = signal<Record<string, string>>({});
