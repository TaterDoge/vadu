import {
  cleanup,
  computed,
  context,
  effect,
  linkedSignal,
  signal,
  untracked,
} from 'nsh';
import { currentWindow } from 'nsh/desktop';

import {
  checkModel,
  isLocalGateway,
  listModels,
  listModelsDraft,
  listPublicLocalModels,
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
  errorMessage: (cause: unknown) => string;
  // 连接未保存的地址前调用，让草稿密钥绑定该地址。
  useAddress: (address: string) => void;
  changeModel: (model: string[]) => void;
};

export function useProviderModels(options: ModelControllerOptions) {
  const catalog = signal<Set<string> | null>(null);
  const models = computed(() => Array.from(catalog() ?? []).slice(0, 500));
  const loading = signal(false);
  const busy = () => options.busy() || loading();
  const listError = signal('');
  const publicList = signal(false);
  const canComparePublic = computed(
    () =>
      options.draft().protocol !== 'anthropic-messages' &&
      isLocalGateway(options.draft().baseUrl),
  );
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
  // 清理依据完整的上游目录，搜索、展示上限和本地勾选状态均不改变目录。
  const missingModels = computed(() => {
    const ids = catalog();
    return ids ? selectedModels().filter((id) => !ids.has(id)) : [];
  });
  const availableModels = computed(() => [
    ...new Set([...models(), ...selectedModels()]),
  ]);
  const pickerModels = computed(() => {
    const ids = catalog();
    return ids ? availableModels().filter((id) => ids.has(id)) : [];
  });
  const checkModelId = computed(
    () => checkSelection() ?? options.draft().model[0] ?? models()[0] ?? null,
  );
  const canAddModel = () =>
    !busy() &&
    isValidModelId(manualModel().trim()) &&
    !isSelected(manualModel().trim());
  const canFetchModels = computed(
    () =>
      !!options.draft().baseUrl.trim() &&
      (!!options.connection() || !!options.draftKey()?.trim()),
  );
  const canCheckModels = () => !!options.connection();

  let networkRequest: AbortController | undefined;
  let background: AbortController | undefined;
  function abort() {
    networkRequest?.abort();
    background?.abort();
    background = undefined;
    loading.set(false);
  }
  // 编辑器随服务商 ID 重新挂载。只跟踪窗口显隐，不因勾选模型或改名重复请求。
  effect(() => {
    if (hidden()) abort();
    else
      untracked(() => {
        if (options.connection() && !options.draftKey())
          fetchModels({ onView: true });
      });
  });
  cleanup(window.on('close', abort));
  cleanup(abort);

  function resetModels() {
    abort();
    modelCheckOpen.set(false);
    modelPickerOpen.set(false);
    manualModel.set('');
    catalog.set(null);
    listError.set('');
    publicList.set(false);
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
      networkRequest?.abort();
    } else if (!catalog() && !listError() && canFetchModels()) {
      fetchModels();
    }
  }

  // forCheck 表示检测弹窗在拉列表：只用已保存的连接与密钥，失败写进弹窗状态，成功不弹 toast。
  function fetchModels(
    fetchOptions: {
      forCheck?: boolean;
      onView?: boolean;
      publicLocal?: boolean;
      onError?: (message: string) => void;
    } = {},
  ) {
    if (busy() || !canFetchModels()) return;
    const profile = options.connection();
    const key = fetchOptions.forCheck ? '' : (options.draftKey()?.trim() ?? '');
    const { baseUrl, protocol } = options.draft();
    const address = baseUrl.trim();
    catalog.set(null);
    listError.set('');
    publicList.set(false);
    const action = async (signal: AbortSignal) => {
      const found = fetchOptions.publicLocal
        ? await listPublicLocalModels(address, signal)
        : profile && !key
          ? await listModels(profile.id, signal)
          : await listModelsDraft(protocol, address, key, signal);
      if (signal.aborted) return;
      publicList.set(!!fetchOptions.publicLocal);
      catalog.set(new Set(found));
      if (!fetchOptions.forCheck && !fetchOptions.onView) {
        const missing = missingModels().length;
        options.showToast(
          missing
            ? `上游未列出 ${missing} 个已选模型。`
            : found.length
              ? `已获取 ${found.length} 个模型。`
              : '模型列表为空，可以手动输入模型 ID。',
          found.length && !missing ? 'success' : 'info',
        );
      }
    };
    if (fetchOptions.onView) {
      // 详情加载期间允许继续编辑，换地址、切换服务商或隐藏窗口会取消本次请求。
      const controller = new AbortController();
      background = controller;
      loading.set(true);
      void action(controller.signal)
        .catch((cause) => {
          if (!controller.signal.aborted)
            listError.set(options.errorMessage(cause));
        })
        .finally(() => {
          if (background !== controller) return;
          background = undefined;
          loading.set(false);
        });
      return;
    }
    if (!profile && !fetchOptions.publicLocal) options.useAddress(address);
    void options.run(withNetworkRequest(action), (message) => {
      listError.set(message);
      (fetchOptions.onError ?? options.showError)(message);
    });
  }

  function addModel() {
    if (!canAddModel()) return;
    options.changeModel([...selectedModels(), manualModel().trim()]);
    manualModel.set('');
  }

  function removeModel(id: string) {
    options.changeModel(selectedModels().filter((value) => value !== id));
  }

  function clearMissingModels() {
    const ids = catalog();
    if (busy() || !ids || !missingModels().length) return;
    // 配置按顺序保存，第一个保留下来的模型自然成为默认模型。
    options.changeModel(selectedModels().filter((id) => ids.has(id)));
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
    if (!catalog() || publicList()) {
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
    listError,
    publicList,
    canComparePublic,
    missingModels,
    clearMissingModels,
    isSelected,
    busy,
    editorBusy: options.busy,
    modelPickerOpen,
    manualModel,
    modelCheckOpen,
    selectCheckModel,
    checking,
    checkStatus,
    availableModels,
    pickerModels,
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
