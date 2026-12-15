import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import process from 'process';

import { AudioPlayer } from 'nsh';

async function playAudioFile(file: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const player = new AudioPlayer(file);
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

export async function playAudioSource(
  source: string | Uint8Array,
  signal: AbortSignal,
) {
  if (typeof source === 'string') {
    await playAudioFile(source, signal);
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
    await playAudioFile(file, signal);
  } finally {
    await unlink(file).catch(() => {});
  }
}
