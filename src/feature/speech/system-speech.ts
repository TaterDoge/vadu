import { spawn } from 'process';

import { getLanguage, type LanguageCode } from '../language/catalog';

export function startSystemSpeech(
  text: string,
  language: LanguageCode | undefined,
  onFinish: (failed: boolean) => void,
) {
  // 文本只走标准输入，避免被解释为命令参数。
  const voice = language ? getLanguage(language).speech.system : undefined;
  const args = voice ? ['-v', voice, '-f', '-'] : ['-f', '-'];
  const child = spawn('/usr/bin/say', args, { stdin: 'pipe' });
  child.on('exit', ({ code }) => onFinish(code !== 0));
  child.write(text);
  child.end();
  return () => child.kill();
}
