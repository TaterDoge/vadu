import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import process, { spawn } from 'process';

import { AudioPlayer, computed, effect, signal, untracked } from 'nsh';

import { bingSpeechChunks } from '../../../api/speech/bing';
import {
  baiduSpeechUrls,
  googleSpeechUrls,
  youdaoSpeechUrls,
} from '../../../api/speech/urls';
import { Settings, systemSpeechSupported } from '../../../feature/settings';

const voices: Record<string, string> = {
  'zh-Hans': 'Tingting',
  'zh-Hant': 'Meijia',
  en: 'Samantha',
  ja: 'Kyoko',
  ko: 'Yuna',
};

type SpeechId = string | symbol;
type Playback = { id: SpeechId; cancel?: () => void };

export type SpeechControls = {
  playing: boolean;
  failed: boolean;
  toggle: () => void;
};

const onlineSources = {
  google: googleSpeechUrls,
  youdao: youdaoSpeechUrls,
  bing: bingSpeechChunks,
  baidu: baiduSpeechUrls,
};

async function playAudio(src: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const player = new AudioPlayer(src);
  let abort: (() => void) | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      player.on('end', resolve);
      player.on('error', reject);
      void player.play().catch(reject);
    });
  } finally {
    if (abort) signal.removeEventListener('abort', abort);
    player.dispose();
  }
}

async function playChunk(source: string | Uint8Array, signal: AbortSignal) {
  if (typeof source === 'string') {
    await playAudio(source, signal);
    return;
  }
  signal.throwIfAborted();
  if (!process.dataDir) throw new Error('无法访问朗读临时目录。');
  const dir = process.dataDir + '/speech';
  await mkdir(dir, { recursive: true });
  signal.throwIfAborted();
  const file = dir + '/' + randomUUID() + '.mp3';
  // Bing 返回 MP3 字节，原生 AudioPlayer 通过临时文件播放。
  try {
    await writeFile(file, source);
    await playAudio(file, signal);
  } finally {
    await unlink(file).catch(() => {});
  }
}

export function useTranslationSpeech() {
  const provider = computed(() => Settings.current()?.speechProvider);
  const online = () => provider() !== undefined && provider() !== 'system';
  const playing = signal<Playback | null>(null);
  const failed = signal<SpeechId | null>(null);

  function stop(id?: SpeechId) {
    const current = playing();
    if (current && (id === undefined || id === current.id)) {
      playing.set(null);
      current.cancel?.();
    }
    if (id === undefined || id === failed()) failed.set(null);
  }

  function finish(current: Playback, error: boolean) {
    if (playing() !== current) return;
    stop(current.id);
    if (error) failed.set(current.id);
  }

  async function playOnline(
    current: Playback,
    selected: keyof typeof onlineSources,
    text: string,
    language: string,
  ) {
    const controller = new AbortController();
    current.cancel = () => controller.abort();
    try {
      for await (const source of onlineSources[selected](
        text,
        language,
        controller.signal,
      )) {
        await playChunk(source, controller.signal);
      }
      finish(current, false);
    } catch {
      finish(current, true);
    }
  }

  function available(language?: string) {
    if (online()) return !!language;
    return (
      provider() === 'system' &&
      systemSpeechSupported &&
      (language === undefined || Object.hasOwn(voices, language))
    );
  }

  function toggle(id: SpeechId, text: string, language?: string) {
    const selected = provider();
    if (!selected || !available(language) || !text.trim()) return;
    if (playing()?.id === id) {
      stop(id);
      return;
    }
    stop();
    const current: Playback = { id };
    playing.set(current);
    if (selected !== 'system') {
      if (language) void playOnline(current, selected, text, language);
      return;
    }
    try {
      // 文本只走标准输入，避免被解释为命令参数。
      const args = language ? ['-v', voices[language], '-f', '-'] : ['-f', '-'];
      const child = spawn('/usr/bin/say', args, { stdin: 'pipe' });
      current.cancel = () => child.kill();
      child.on('exit', ({ code }) => {
        current.cancel = undefined;
        finish(current, code !== 0);
      });
      child.write(text);
      child.end();
    } catch {
      finish(current, true);
    }
  }

  function controls(
    id: SpeechId,
    text: string,
    language?: string,
  ): SpeechControls | undefined {
    if (!available(language)) return;
    return {
      playing: playing()?.id === id,
      failed: failed() === id,
      toggle: () => toggle(id, text, language),
    };
  }

  effect(() => {
    provider();
    return () => untracked(stop);
  });
  return { controls, online, stop };
}

export type TranslationSpeech = ReturnType<typeof useTranslationSpeech>;
