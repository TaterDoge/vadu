import { signal } from 'nsh';
import { Window } from 'nsh/desktop';

export const settingsOpen = signal(false);

export function openSettings() {
  settingsOpen.set(true);
  Window.get('main')?.focus();
}

export function hideSettings() {
  Window.get('main')?.hide();
}
