import { type ChildProcess, spawn } from 'process';

import { cleanup, platform, signal } from 'nsh';

const voices: Record<string, string> = {
  'zh-Hans': 'Tingting',
  'zh-Hant': 'Meijia',
  en: 'Samantha',
  ja: 'Kyoko',
  ko: 'Yuna',
};

export function useTranslationSpeech() {
  const supported = platform.os === 'macos';
  const playing = signal<{ profileId: string; child: ChildProcess } | null>(
    null,
  );
  const failed = signal<string | null>(null);

  function stop(profileId?: string) {
    const current = playing();
    if (
      current &&
      (profileId === undefined || profileId === current.profileId)
    ) {
      playing.set(null);
      current.child.kill();
    }
    if (profileId === undefined || profileId === failed()) failed.set(null);
  }

  function toggle(profileId: string, text: string, language: string) {
    if (!supported || !text.trim() || !Object.hasOwn(voices, language)) return;
    if (playing()?.profileId === profileId) {
      stop(profileId);
      return;
    }
    stop();
    try {
      // 译文只走标准输入，命令和参数不接收服务商返回的内容。
      const child = spawn('/usr/bin/say', ['-v', voices[language], '-f', '-'], {
        stdin: 'pipe',
      });
      playing.set({ profileId, child });
      child.on('exit', ({ code }) => {
        if (playing()?.child !== child) return;
        playing.set(null);
        if (code !== 0) failed.set(profileId);
      });
      child.write(text);
      child.end();
    } catch {
      stop(profileId);
      failed.set(profileId);
    }
  }

  cleanup(stop);
  return { supported, playing, failed, stop, toggle };
}

export type TranslationSpeech = ReturnType<typeof useTranslationSpeech>;
