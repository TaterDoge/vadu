import { Picker } from 'nsh';
import { PromptExport } from 'vadu-prompt-export';

import { invalidConfig, SettingsError } from '../validation';
import { promptJsonLimit, type TranslationPrompt } from './config';

export async function pickPromptJson() {
  let picked;
  try {
    [picked] = await Picker.pickFiles({
      multiple: false,
      filters: [{ name: 'JSON', extensions: ['json'] }],
      maxSize: promptJsonLimit * 4,
    });
  } catch {
    throw new SettingsError(
      'PROMPT_FILE_READ_FAILED',
      '无法打开提示词文件选择器，请重试。',
    );
  }
  if (!picked) return null;
  if (!picked.name.toLowerCase().endsWith('.json')) {
    throw invalidConfig('请选择 .json 格式的提示词文件。');
  }
  if (!picked.file) throw invalidConfig('提示词 JSON 文件太大。');
  try {
    return await picked.file.text();
  } catch {
    throw new SettingsError(
      'PROMPT_FILE_READ_FAILED',
      '无法读取提示词 JSON 文件。',
    );
  }
}

export async function exportPromptJson(prompts: TranslationPrompt[]) {
  const json = JSON.stringify(
    prompts.map(({ name, systemPrompt, prompt }) => ({
      name,
      systemPrompt,
      prompt,
    })),
    null,
    2,
  );
  try {
    return await PromptExport.write(json + '\n');
  } catch {
    throw new SettingsError(
      'PROMPT_FILE_WRITE_FAILED',
      '无法保存提示词 JSON，请检查下载目录是否可写。',
    );
  }
}
