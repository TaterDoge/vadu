import { cleanup, computed, context, effect, linkedSignal, signal } from 'nsh';
import { currentWindow } from 'nsh/desktop';

import {
  checkModel,
  listModels,
  listModelsDraft,
} from '../../../../api/models';
import {
  isValidModelId,
  type ProviderProfile,
} from '../../../../feature/settings/providers/config';

type ModelDraft = Pick<ProviderProfile, 'model' | 'protocol' | 'baseUrl'>;

type ModelControllerOptions = {
  draft: () => ModelDraft;
  connection: () => ProviderProfile | null;
  draftKey: () => string | null;
  busy: () => boolean;
  run: (
    action: () => Promise<void>,
    onError?: (message: string) => void,
  ) => Promise<void>;
  showToast: (message: string, type?: 'success' | 'info') => void;
  showError: (message: string) => void;
  // 连接未保存的地址前调用，让草稿密钥绑定该地址。
  useAddress: (address: string) => void;
  changeModel: (model: string[]) => void;
};

export function useProviderModels(options: ModelControllerOptions) {
  const models = signal<string[]>([]);
  const modelPickerOpen = signal(false);
  const manualModel = signal('');
  const window = currentWindow();
  const hidden = computed(() => window.state()?.visible === false);
  const modelCheckOpen = linkedSignal(() => {
    hidden();
    return false;
  });
  const checkSelection = signal<string | null>(null);
  const checking = signal(false);
  const checkStatus = signal('');
  const selectedModels = computed(() => options.draft().model);
  const selectedIds = computed(() => new Set(selectedModels()));
  const isSelected = (id: string) => selectedIds().has(id);
  const availableModels = computed(() => [
    ...new Set([...models(), ...selectedModels()]),
  ]);
  const checkModelId = computed(
    () => checkSelection() ?? options.draft().model[0] ?? models()[0] ?? null,
  );
  const canAddModel = () =>
    !options.busy() &&
    isValidModelId(manualModel().trim()) &&
    !isSelected(manualModel().trim());
  const canFetchModels = computed(
    () =>
      !!options.draft().baseUrl.trim() &&
      (!!options.connection() || !!options.draftKey()?.trim()),
  );
  const canCheckModels = () => !!options.connection();

  let networkRequest: AbortController | undefined;
  const abort = () => networkRequest?.abort();
  effect(() => {
    if (hidden()) abort();
  });
  cleanup(window.on('close', abort));
  cleanup(abort);

  function resetModels() {
    modelCheckOpen.set(false);
    modelPickerOpen.set(false);
    manualModel.set('');
    models.set([]);
  }

  function withNetworkRequest(action: (signal: AbortSignal) => Promise<void>) {
    return async () => {
      const controller = new AbortController();
      networkRequest = controller;
      try {
        await action(controller.signal);
      } catch (cause) {
        if (!controller.signal.aborted) throw cause;
      } finally {
        networkRequest = undefined;
      }
    };
  }

  function changeModelPicker(open: boolean) {
    modelPickerOpen.set(open);
    if (!open) {
      manualModel.set('');
      abort();
    } else if (canFetchModels() && models().length === 0) {
      fetchModels();
    }
  }

  // forCheck 表示检测弹窗在拉列表：只用已保存的连接与密钥，失败写进弹窗状态，成功不弹 toast。
  function fetchModels(
    fetchOptions: {
      forCheck?: boolean;
      onError?: (message: string) => void;
    } = {},
  ) {
    if (options.busy() || !canFetchModels()) return;
    const profile = options.connection();
    const key = fetchOptions.forCheck ? '' : (options.draftKey()?.trim() ?? '');
    const { baseUrl, protocol } = options.draft();
    const address = baseUrl.trim();
    const action = withNetworkRequest(async (signal) => {
      const found =
        profile && !key
          ? await listModels(profile.id, signal)
          : await listModelsDraft(protocol, address, key, signal);
      if (signal.aborted) return;
      models.set(found);
      if (!fetchOptions.forCheck) {
        options.showToast(
          found.length
            ? `已获取 ${found.length} 个模型。`
            : '模型列表为空，可以手动输入模型 ID。',
          found.length ? 'success' : 'info',
        );
      }
    });
    if (profile) {
      void options.run(action, fetchOptions.onError ?? options.showError);
    } else {
      options.useAddress(address);
      void options.run(action);
    }
  }

  function addModel() {
    if (!canAddModel()) return;
    options.changeModel([...selectedModels(), manualModel().trim()]);
    manualModel.set('');
  }

  function removeModel(id: string) {
    options.changeModel(selectedModels().filter((value) => value !== id));
  }

  function toggleModel(id: string) {
    if (isSelected(id)) removeModel(id);
    else options.changeModel([...selectedModels(), id]);
  }

  function setDefaultModel(id: string) {
    options.changeModel([
      id,
      ...selectedModels().filter((value) => value !== id),
    ]);
  }

  function selectCheckModel(id: string | null) {
    checkSelection.set(id);
    checkStatus.set('');
  }

  function openModelCheck() {
    if (options.busy() || !canCheckModels()) return;
    checkSelection.set(null);
    checkStatus.set('');
    modelCheckOpen.set(true);
    if (models().length === 0) {
      fetchModels({ forCheck: true, onError: checkStatus.set });
    }
  }

  function closeModelCheck() {
    modelCheckOpen.set(false);
    abort();
  }

  function testModel() {
    const profile = options.connection();
    const model = checkModelId();
    if (options.busy() || !profile || model === null) {
      return;
    }
    void options.run(
      withNetworkRequest(async (signal) => {
        checking.set(true);
        try {
          checkStatus.set(`正在检测：${model}`);
          await checkModel(profile.id, model, signal);
          if (!signal.aborted) checkStatus.set(`模型 ${model} 可以正常对话。`);
        } finally {
          checking.set(false);
        }
      }),
      checkStatus.set,
    );
  }

  return {
    selectedModels,
    isSelected,
    busy: options.busy,
    modelPickerOpen,
    manualModel,
    modelCheckOpen,
    selectCheckModel,
    checking,
    checkStatus,
    availableModels,
    checkModelId,
    canAddModel,
    canFetchModels,
    canCheckModels,
    resetModels,
    changeModelPicker,
    fetchModels,
    addModel,
    removeModel,
    toggleModel,
    setDefaultModel,
    openModelCheck,
    closeModelCheck,
    testModel,
  };
}

export const ProviderModelsContext = context<ReturnType<
  typeof useProviderModels
> | null>(null);

export function useProviderModelStore() {
  const models = ProviderModelsContext();
  if (!models) throw new Error('服务商模型编辑区未挂载。');
  return models;
}
