import { expect, open, type OpenOptions, test } from 'nsh/test';

import { llmResponses, translationBody } from './fixtures/llm-responses';
import {
  provider,
  providerStorage,
  providerStorageWithKeys,
} from './fixtures/provider-config';
import { reopenSettings } from './fixtures/reopen-settings';

const list = 'id:providers-list-scroll';
const emptyList = 'id:providers-list-empty';
const name = 'id:provider-name';
const address = 'id:provider-base-url';
const model = 'id:provider-model';
const modelList = 'id:provider-model-list';
const modelSearch = 'label:搜索模型';
const clearMissing = 'label:清理失效模型';
const modelRefresh = 'label:刷新模型列表';
const modelDrawer = 'label:管理模型';
const modelDone = 'label:完成选择';
const modelCheck = 'id:provider-health-check';
const checkDialog = 'id:provider-health-dialog';
const checkSelect = 'id:provider-health-model';
const startCheck = `${checkDialog} >> label:开始`;
const cancelCheck = `${checkDialog} >> label:取消`;
const manualModel = 'label:手动输入模型 ID';
const addModel = 'label:添加模型';
const keyInput = 'id:provider-api-key';
const toast = 'id:provider-toast';
const filter = 'label:按启用状态筛选';
const advanced = 'label:高级选项';
const temperature = 'label:温度';
const providerOptions = 'label:服务商选项';
const headers = 'label:请求头';
const category = 'id:settings-providers';
const general = 'id:settings-general';
const utilityModel = 'id:utility-model';
const utilityStatus = 'id:utility-model-settings';
const compactViewportWidth = 500;
const profiles = [provider('1', 'test'), provider('2', 'aaa')];
const seeded = providerStorage(...profiles);
const seededWithKeys = providerStorageWithKeys(...profiles);

async function openProviders(options: OpenOptions = {}) {
  const app = await open('./fixtures/SettingsApp.tsx', {
    platform: 'macos',
    width: 960,
    height: 620,
    storage: seeded,
    ...options,
  });
  await reopenSettings(app);
  await app.setViewport(options.width ?? 960, options.height ?? 620);
  await app.press(category);
  return app;
}

test('已有服务商失焦保存文本，开关和协议即时保存，重开可读取', async () => {
  const app = await openProviders({ storage: seededWithKeys });
  const enabled = 'id:provider-enabled';
  const protocol = 'id:provider-protocol';
  expect(app.shows('label:保存')).toBe(false);

  await app.type(name, ' 自动保存');
  expect(app.storage()).toEqual(seededWithKeys);
  await app.keyboard.press('tab');
  await app.waitFor('label:test 自动保存，已启用');

  await app.press(enabled);
  await app.waitFor('label:test 自动保存，已停用');
  await app.press(protocol);
  await app.press('text:Responses (/responses)');
  await app.waitUntil(
    () =>
      JSON.parse(app.storage()['vadu.config']).profiles[0].protocol ===
      'responses',
  );
  const reopened = await openProviders({ storage: app.storage() });
  expect(reopened.value(name)).toBe('test 自动保存');
  expect(reopened.shows('label:test 自动保存，已停用')).toBe(true);
  expect(reopened.shows(`${protocol} >> text:Responses (/responses)`)).toBe(
    true,
  );
});

test('可复制服务商配置，副本独立保存并保留绑定 API Key', async () => {
  const source = provider('copy-source', '测试服务商', {
    protocol: 'responses',
    baseUrl: 'https://source.example/v1',
    model: ['model-a', 'model-b'],
    enabled: false,
    temperature: 0.8,
    modelThinking: { 'model-a': 'low', 'model-b': 'default' },
    providerOptions: '{"max_tokens":512}',
    headers: '{"X-Client":"source"}',
  });
  const storage: Record<string, string> = providerStorageWithKeys(source);
  const app = await openProviders({ height: 940, storage });
  const copyButton = 'label:复制';
  const deleteButton = 'label:删除';
  expect(app.shows(copyButton)).toBe(true);
  const copyLayout = app.layout(copyButton)!;
  const deleteLayout = app.layout(deleteButton)!;
  expect(copyLayout.y).toBe(deleteLayout.y);
  expect(copyLayout.x).toBeLessThan(deleteLayout.x);

  await app.press(copyButton);
  await app.waitFor('label:测试服务商（副本），已停用');
  await app.waitUntil(() => app.enabled('label:显示密钥'));
  expect(app.value(name)).toBe('测试服务商（副本）');

  const profiles = JSON.parse(app.storage()['vadu.config']).profiles;
  expect(profiles).toHaveLength(2);
  const duplicate = profiles.find(
    (profile: { id: string }) => profile.id !== source.id,
  );
  expect(duplicate).toMatchObject({
    ...source,
    id: duplicate.id,
    name: '测试服务商（副本）',
  });
  expect(typeof duplicate.id).toBe('string');
  expect(duplicate.id).not.toBe('');
  expect(duplicate.id).not.toBe(source.id);
  expect(app.storage()[`vadu.secret.${duplicate.id}`]).toBe(
    storage['vadu.secret.copy-source'],
  );

  await app.clear(name);
  await app.type(name, '独立副本');
  await app.keyboard.press('tab');
  await app.waitUntil(() => {
    const savedProfiles = JSON.parse(app.storage()['vadu.config']).profiles;
    return savedProfiles.some(
      (profile: { id: string; name: string }) =>
        profile.id === duplicate.id && profile.name === '独立副本',
    );
  });
  await app.press(advanced);
  await app.press('label:model-a 的思考参数');
  await app.press('text:高 · high');
  await app.waitUntil(
    () =>
      JSON.parse(app.storage()['vadu.config']).profiles[1].modelThinking[
        'model-a'
      ] === 'high',
  );
  const updatedProfiles = JSON.parse(app.storage()['vadu.config']).profiles;
  expect(updatedProfiles[0].modelThinking).toEqual(source.modelThinking);
  expect(
    updatedProfiles.find((profile: { id: string }) => profile.id === source.id)
      .name,
  ).toBe(source.name);
});

test('切换服务商时先保存失焦字段，且只更新原服务商', async () => {
  const app = await openProviders({ storage: seededWithKeys });
  await app.type(name, ' 已修改');
  await app.press('label:aaa，已启用');
  expect(app.value(name)).toBe('aaa');
  await app.waitFor('label:test 已修改，已启用');
  await app.press('label:test 已修改，已启用');
  expect(app.value(name)).toBe('test 已修改');
});

test('配置写入失败时提示错误，不发布草稿且允许重试', async () => {
  const storage: Record<string, string> = { ...seededWithKeys };
  let reject = true;
  const app = await openProviders({
    modules: {
      nsh: {
        'Storage.getItem': (key: string) => storage[key] ?? null,
        'Storage.setItem': (key: string, value: string) => {
          if (reject) throw new Error('private storage detail');
          storage[key] = value;
        },
      },
    },
  });
  await app.type(name, ' 草稿');
  await app.press('label:aaa，已启用');
  await app.waitFor(`${toast} >> text:服务商修改未保存，请重试。`);
  expect(app.shows(`${toast}-icon`)).toBe(true);
  expect(app.shows('label:test，已启用')).toBe(true);
  expect(app.shows('text:private storage detail')).toBe(false);
  expect(storage).toEqual(seededWithKeys);
  await app.press('label:test，已启用');
  expect(app.value(name)).toBe('test');

  reject = false;
  await app.clear(name);
  await app.press('id:provider-enabled');
  await app.waitFor('label:test，已停用');
  expect(JSON.parse(storage['vadu.config']).profiles[0]).toMatchObject({
    name: 'test',
    enabled: false,
  });
});

test('配置损坏时提示错误并禁止新增服务商', async () => {
  const app = await openProviders({ storage: { 'vadu.config': '{' } });
  expect(app.shows('label:新增翻译服务商')).toBe(false);
  expect(app.texts().join('')).toContain('配置文件损坏');
  expect(app.storage()['vadu.config']).toBe('{');
});

test('服务商可选择、筛选与切换翻译、识别、朗读分类', async () => {
  const app = await openProviders();
  const searchBar = 'label:服务商搜索与筛选';
  const bar = app.layout(searchBar)!;
  const button = app.layout(filter)!;
  const rightInset = bar.x + bar.width - (button.x + button.width);
  expect(rightInset).toBe(button.y - bar.y);
  expect(app.shows(`${list} >> label:test，已启用`)).toBe(true);
  expect(app.value(name)).toBe('test');
  await app.press('label:aaa，已启用');
  expect(app.value(name)).toBe('aaa');
  await app.type(`${searchBar} >> label:搜索服务商`, '  TESt  ');
  expect(app.shows('text:全部状态')).toBe(false);
  await app.press(`${searchBar} >> ${filter}`);
  await app.press('text:仅已停用');
  expect(app.shows(`${emptyList} >> text:没有匹配的服务商`)).toBe(true);
  expect(app.value(name)).toBe('aaa');
  await app.waitUntil(() => !app.shows('text:仅已停用'));
  await app.press(filter);
  await app.press('text:仅已启用');
  expect(app.shows('label:test，已启用')).toBe(true);
  expect(app.shows('label:aaa，已启用')).toBe(false);

  await app.press('label:识别');
  expect(app.shows('id:ocr-settings')).toBe(true);
  expect(app.shows('id:ocr-settings >> text:截图识别')).toBe(true);
  expect(app.texts().join(' ')).not.toContain('Spatial');
  expect(app.shows('label:新增翻译服务商')).toBe(false);
  await app.press('label:朗读');
  expect(app.shows('id:speech-providers >> text:有道')).toBe(true);
  expect(app.shows('label:新增翻译服务商')).toBe(false);
  await app.press('label:翻译');
  expect(app.shows(`${list} >> label:aaa，已启用`)).toBe(true);
});

test('首次使用默认有道，非 macOS 可选在线朗读，系统选项禁用', async () => {
  const app = await openProviders({ platform: 'windows', storage: {} });
  await app.press('label:朗读');
  expect(app.shows('id:speech-providers >> text:有道')).toBe(true);
  expect(JSON.parse(app.storage()['vadu.config']).settings.speechProvider).toBe(
    'youdao',
  );
  await app.press('id:speech-provider');
  expect(
    app.accessibility('role:listbox')?.children.map(({ name, disabled }) => ({
      name,
      disabled,
    })),
  ).toEqual([
    { name: '有道', disabled: false },
    { name: 'google', disabled: false },
    { name: 'bing', disabled: false },
    { name: 'baidu', disabled: false },
    { name: '系统', disabled: true },
  ]);
  await app.press('text:baidu');
  expect(JSON.parse(app.storage()['vadu.config']).settings.speechProvider).toBe(
    'baidu',
  );
});

test('删除服务商确认期间失焦保持可见，取消后恢复焦点和自动隐藏', async () => {
  const app = await openProviders();
  const settings = app.window('main');
  await app.press('label:删除');
  await app.waitFor('id:delete-confirmation >> text:删除服务商？');
  await app.wait(350);
  expect(settings.state()?.visible).toBe(true);
  await app.press('id:delete-confirmation >> label:取消');
  await app.waitUntil(() => !app.shows('id:delete-confirmation'));
  await app.wait(300);
  expect(settings.state()).toMatchObject({ visible: true, focused: true });
  await app.host.send('focus-other-window');
  await app.waitUntil(() => settings.state()?.visible === false);
});

test('连续新增各自使用独立草稿，创建和删除后同步列表选中项', async () => {
  const app = await openProviders({ height: 900 });
  const add = 'label:新增翻译服务商';
  await app.type('label:搜索服务商', 'aaa');
  await app.press(add);
  await app.type(name, '临时草稿');
  await app.press(advanced);
  await app.press(add);
  expect(app.value(name)).toBe('');
  expect(app.shows(temperature)).toBe(false);

  await app.type(name, '新服务商');
  await app.type(address, 'https://new.example/v1');
  await app.type(keyInput, 'fake-new-provider-key');
  await app.press('label:保存服务商');
  expect(app.shows(`${list} >> label:新服务商，已启用`)).toBe(true);
  await app.press('label:删除');
  await app.press('id:delete-confirmation >> label:确认删除');
  expect(app.value(name)).toBe('test');
  expect(app.shows(`${list} >> label:新服务商，已启用`)).toBe(false);
  await app.press('label:aaa，已启用');
  expect(app.value(name)).toBe('aaa');
});

test('新输入的 API Key 可切换显示，切换服务商后恢复隐藏', async () => {
  const app = await openProviders();
  const showKey = 'label:显示密钥';
  const hideKey = 'label:隐藏密钥';
  const key = 'fake-test-key';
  expect(app.enabled(showKey)).toBe(false);
  await app.press('label:新增翻译服务商');

  await app.type(keyInput, key);
  await app.press(showKey);
  expect(app.shows(hideKey)).toBe(true);
  expect(app.value(keyInput)).toBe(key);
  await app.press(hideKey);
  expect(app.shows(showKey)).toBe(true);
  expect(app.value(keyInput)).toBe(key);

  await app.press(showKey);
  await app.type(keyInput, '-more');
  expect(app.accessibility(hideKey)?.pressed).toBe('true');
  await app.clear(keyInput);
  expect(app.enabled(showKey)).toBe(false);
  await app.type(keyInput, key);
  expect(app.accessibility(showKey)?.pressed).toBe('false');
  await app.press(showKey);
  await app.press('label:aaa，已启用');
  expect(app.value(keyInput)).toBe('');
  expect(app.shows(showKey)).toBe(true);
  expect(app.enabled(showKey)).toBe(false);
});

test('已保存的 API Key 以实际值切换遮罩，切换服务商或隐藏窗口后收起', async () => {
  const key = 'fake-saved-key';
  const credential = JSON.stringify({
    base_url: 'https://example.com/v1',
    key,
  });
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    width: 960,
    height: 800,
    storage: { ...seeded, 'vadu.secret.1': credential },
    host: {},
  });
  const showKey = 'label:显示密钥';
  const hideKey = 'label:隐藏密钥';
  await app.press(category);
  await app.waitUntil(() => app.enabled(showKey));
  expect(app.shows('label:清除密钥')).toBe(false);
  expect(app.value(keyInput)).toBe(key);

  await app.press(showKey);
  expect(app.value(keyInput)).toBe(key);
  await app.press(hideKey);
  expect(app.value(keyInput)).toBe(key);

  await app.press(showKey);
  await app.press('label:aaa，已启用');
  expect(app.value(keyInput)).toBe('');
  expect(app.enabled(showKey)).toBe(false);
  await app.press('label:test，已启用');
  await app.waitUntil(() => app.enabled(showKey));
  await app.press(showKey);
  await app.host.send('hide-settings');
  await app.host.send('open-settings');
  await app.waitUntil(() => app.enabled(showKey));
  expect(app.value(keyInput)).toBe(key);

  expect(app.enabled(showKey)).toBe(true);
  expect(app.storage()['vadu.secret.1']).toBe(credential);
  expect(app.storage()['vadu.config']).not.toContain(key);
});

test('编辑接口地址后，迟到的旧凭据不能填回输入框', async () => {
  const app = await open('./fixtures/DelayedProviderKey.tsx', {
    platform: 'macos',
    width: 960,
    height: 800,
    host: {},
    clock: {},
    storage: {
      ...seeded,
      'vadu.secret.1': JSON.stringify({
        base_url: 'https://example.com/v1',
        key: 'fake-late-key',
      }),
    },
  });
  await app.waitFor('text:正在读取本地存储…');
  await app.clear(address);
  await app.type(address, 'https://different.example/v1');
  await app.host.send('release-key');
  expect(app.value(keyInput)).toBe('');
  expect(app.enabled('label:显示密钥')).toBe(false);
  await app.press(modelList);
  expect(app.enabled(modelRefresh)).toBe(false);
  expect(app.requests().map((req) => req.url)).toEqual([
    'https://example.com/v1/models',
  ]);
});

test('改回旧地址后重新读取原凭据，不发送未通过校验的密钥', async () => {
  const savedAddress = 'https://example.com/v1';
  const savedKey = 'fake-saved-a';
  const credential = JSON.stringify({ base_url: savedAddress, key: savedKey });
  const storage = { ...seeded, 'vadu.secret.1': credential };
  const app = await openProviders({
    height: 900,
    storage,
    network: {
      [`${savedAddress}/models`]: { body: { data: [{ id: 'model-a' }] } },
    },
  });
  await app.clear(address);
  await app.type(address, 'https://other.example/v1');
  await app.type(keyInput, 'invalid key');
  await app.keyboard.press('shift+tab');
  await app.waitFor(`${toast} >> text:请输入不含空白的有效 API Key。`);
  expect(app.storage()).toEqual(storage);

  await app.clear(address);
  await app.type(address, savedAddress);
  await app.press(modelList);
  await app.waitFor('label:model-a');
  expect(app.requests()).toHaveLength(2);
  for (const request of app.requests()) {
    expect(request).toMatchObject({
      url: `${savedAddress}/models`,
      headers: { authorization: `Bearer ${savedKey}` },
    });
  }
});

test('首次保存允许空模型，HTTP 地址直接连接，启停与删除写入配置', async () => {
  const height = 800;
  const key = 'fake-first-save-key';
  const app = await openProviders({ height, storage: {} });
  expect(app.shows('id:providers-empty >> text:暂无翻译服务商')).toBe(true);
  expect(app.shows('label:服务商搜索与筛选')).toBe(false);
  expect(app.shows('id:provider-editor-scroll')).toBe(false);
  await app.press('id:providers-empty >> label:新增翻译服务商');
  expect(app.shows('id:providers-empty')).toBe(false);
  expect(app.shows('label:服务商搜索与筛选')).toBe(false);
  await app.press('label:保存服务商');
  expect(app.shows('text:请填写名称和接口地址。')).toBe(true);
  await app.press(modelList);
  expect(app.enabled(modelRefresh)).toBe(false);
  await app.press(modelDone);

  await app.type(name, ' 新服务商 ');
  await app.type(address, 'http://127.0.0.1:9876/v1/');
  await app.press('label:保存服务商');
  await app.waitFor(`${toast} >> text:请填写 API Key。`);

  await app.type(keyInput, key);
  await app.press('label:保存服务商');
  await app.waitFor(`${toast} >> text:服务商已新增。`);
  await app.waitUntil(() => app.value(keyInput) === key);
  expect(app.value(name)).toBe('新服务商');
  expect(app.shows(`${model} >> text:未选择模型`)).toBe(true);
  expect(app.enabled(modelList)).toBe(true);
  expect(app.shows('label:服务商搜索与筛选')).toBe(true);
  expect(app.shows(`${list} >> label:新服务商，已启用`)).toBe(true);

  // 先关闭新增成功提示，避免通知遮挡后续操作。
  await app.keyboard.press('escape');
  await app.waitUntil(() => !app.shows(toast));
  await app.press('id:provider-enabled');
  await app.waitFor('label:新服务商，已停用');
  await app.press(filter);
  await app.press('text:仅已启用');
  expect(app.shows(list)).toBe(false);
  expect(app.shows('text:没有匹配的服务商')).toBe(true);
  await app.press(filter);
  await app.press('text:仅已停用');
  expect(app.shows('label:新服务商，已停用')).toBe(true);

  const storage = app.storage();
  const [{ id }] = JSON.parse(storage['vadu.config']).profiles;
  const credential = `vadu.secret.${id}`;
  expect(JSON.parse(storage[credential])).toEqual({
    base_url: 'http://127.0.0.1:9876/v1',
    key,
  });
  expect(storage['vadu.config']).not.toContain(key);
  const reopened = await openProviders({ height, storage });
  expect(reopened.shows('label:新服务商，已停用')).toBe(true);
  expect(reopened.value(address)).toBe('http://127.0.0.1:9876/v1');
  await reopened.press('label:删除');
  await reopened.waitFor(
    'id:delete-confirmation >> text:删除「新服务商」及其 API Key。',
  );
  await reopened.keyboard.press('escape');
  await reopened.waitUntil(() => !reopened.shows('id:delete-confirmation'));
  expect(reopened.storage()).toEqual(storage);
  await reopened.press('label:删除');
  await reopened.press('id:delete-confirmation >> label:确认删除');
  expect(reopened.shows('id:providers-empty >> text:暂无翻译服务商')).toBe(
    true,
  );
  expect(reopened.shows('label:服务商搜索与筛选')).toBe(false);
  expect(Object.hasOwn(reopened.storage(), credential)).toBe(false);
  expect(JSON.parse(reopened.storage()['vadu.config']).profiles).toEqual([]);
});

test('未保存的服务商可先用输入的地址和密钥获取模型', async () => {
  const key = 'fake-draft-key';
  const app = await openProviders({
    height: 900,
    storage: {},
    network: {
      'https://draft.example/v1/models': {
        body: { data: [{ id: 'draft-model' }, { id: 'other-model' }] },
      },
    },
  });
  const initialStorage = app.storage();
  await app.press('label:新增翻译服务商');
  await app.type(address, 'https://draft.example/v1');
  await app.press(modelList);
  expect(app.enabled(modelRefresh)).toBe(false);
  expect(app.requests()).toEqual([]);
  await app.press(modelDone);
  await app.type(keyInput, key);

  await app.press(modelList);
  await app.waitFor(`${toast} >> text:已获取 2 个模型。`);
  expect(app.requests()).toHaveLength(1);
  expect(app.requests()[0]).toMatchObject({
    method: 'GET',
    url: 'https://draft.example/v1/models',
    headers: { authorization: `Bearer ${key}` },
  });
  await app.waitFor('label:draft-model');
  await app.press('label:draft-model');
  expect(app.shows(modelDrawer)).toBe(true);
  expect(app.shows('text:完成(已选1个)')).toBe(true);
  await app.press('label:other-model');
  expect(app.shows('text:完成(已选2个)')).toBe(true);
  await app.press(modelDone);
  await app.waitUntil(() => !app.shows(modelDrawer));
  expect(app.shows(modelDrawer)).toBe(false);
  expect(app.shows(`${model} >> text:draft-model`)).toBe(true);
  expect(app.shows(`${model} >> text:other-model`)).toBe(true);
  // 获取模型不写入配置或凭据。
  expect(app.storage()).toEqual(initialStorage);
  expect(app.requests()).toHaveLength(1);
  expect(app.requests()[0]).toMatchObject({
    method: 'GET',
    url: 'https://draft.example/v1/models',
    headers: { authorization: `Bearer ${key}` },
  });

  await app.type(name, '新服务商');
  await app.press('label:保存服务商');
  await app.waitFor('label:新服务商，已启用');
  const [{ id, model: savedModel }] = JSON.parse(
    app.storage()['vadu.config'],
  ).profiles;
  expect(savedModel).toEqual(['draft-model', 'other-model']);
  expect(JSON.parse(app.storage()[`vadu.secret.${id}`])).toEqual({
    base_url: 'https://draft.example/v1',
    key,
  });
  expect(app.storage()['vadu.config']).not.toContain(key);
});

test('右侧模型抽屉支持多选、取消勾选和手动添加，保存后恢复', async () => {
  const network = {
    'https://example.com/v1/models': {
      body: { data: [{ id: 'model-a' }, { id: 'model-b' }] },
    },
  };
  const app = await openProviders({
    storage: providerStorageWithKeys(provider('one', '测试', { model: [] })),
    network,
  });
  await app.press(modelList);
  await app.waitFor('label:model-b');
  const search = app.layout(modelSearch)!;
  expect(search.x).toBeGreaterThan(480);
  expect(app.shows(modelDone)).toBe(true);
  await app.press('label:model-a');
  await app.press('label:model-b');
  expect(app.accessibility('label:model-a')?.checked).toBe('true');
  expect(app.accessibility('label:model-b')?.checked).toBe('true');
  await app.press('label:model-a');
  expect(app.accessibility('label:model-a')?.checked).not.toBe('true');
  await app.type(manualModel, 'custom-model');
  await app.press(addModel);
  expect(app.shows(clearMissing)).toBe(true);
  await app.type(manualModel, 'custom-model');
  expect(app.enabled(addModel)).toBe(false);
  await app.press(modelDone);
  expect(app.shows(`${model} >> text:model-b`)).toBe(true);
  expect(app.shows(`${model} >> text:custom-model`)).toBe(true);
  const storage = app.storage();
  expect(JSON.parse(storage['vadu.config']).profiles[0].model).toEqual([
    'model-b',
    'custom-model',
  ]);

  const reopened = await openProviders({ storage, network });
  await reopened.press(modelList);
  await reopened.waitFor('label:model-b');
  expect(reopened.accessibility('label:model-b')?.checked).toBe('true');
  await reopened.waitFor(clearMissing);
  await reopened.setViewport(600, 400);
  expect(reopened.shows(modelSearch)).toBe(true);
  expect(reopened.shows(modelDone)).toBe(true);
  await reopened.press(modelDone);
  expect(reopened.shows(`${model} >> text:model-b`)).toBe(true);
  expect(reopened.shows(`${model} >> text:custom-model`)).toBe(true);
});

test('本机网关拒绝密钥后保留错误，用户可单独核对公开列表并清理', async () => {
  const qwen = 'blueneo/qwen4-35b-a3b';
  const baseUrl = 'http://localhost:3425/';
  const storage: Record<string, string> = providerStorageWithKeys(
    provider('one', 'magpie', {
      baseUrl,
      headers: '{"X-Profile":"private"}',
      model: ['keep', qwen],
    }),
  );
  let lists = 0;
  const app = await openProviders({
    storage,
    clock: {},
    network: {
      'http://localhost:3425/models': () =>
        ++lists === 1
          ? { status: 403, body: 'denied' }
          : { body: { data: [{ id: 'keep' }] } },
    },
  });
  await app.press(modelList);
  const compare = 'label:核对本机公开列表';
  await app.waitFor(compare);
  await app.wait(6000);
  await app.type(modelSearch, 'qwe');
  expect(
    app.shows('text:无法核对已选模型。服务商拒绝访问，请检查 API Key 和权限。'),
  ).toBe(true);
  expect(app.shows(`label:${qwen}`)).toBe(false);
  expect(app.shows(clearMissing)).toBe(false);
  expect(app.requests()).toHaveLength(1);
  await app.press(compare);
  await app.waitFor(clearMissing);
  expect(app.requests()[1].headers.authorization).toBe(undefined);
  expect(app.requests()[1].headers['x-profile']).toBe(undefined);
  expect(app.shows(`label:${qwen}`)).toBe(false);
  await app.press(clearMissing);
  expect(JSON.parse(app.storage()['vadu.config']).profiles[0].model).toEqual([
    'keep',
  ]);
  expect(app.storage()['vadu.secret.one']).toBe(storage['vadu.secret.one']);
});

test('每次查看服务商只拉取一次，标题右侧一键清理失效默认模型并保留其余顺序', async () => {
  const qwen = 'blueneo/qwen4-35b-a3b';
  const selected = [qwen, 'old', 'z-next', 'a-last'];
  const app = await openProviders({
    storage: providerStorageWithKeys(
      provider('one', 'magpie', { model: selected }),
      provider('two', 'other', {
        baseUrl: 'https://other.example/v1',
        model: ['ok'],
      }),
    ),
    network: {
      'https://example.com/v1/models': {
        body: { data: [{ id: 'a-last' }, { id: 'z-next' }] },
      },
      'https://other.example/v1/models': { body: { data: [{ id: 'ok' }] } },
    },
  });
  const missing = (id: string) => `${model} >> label:${id} 模型已失效`;
  await app.waitFor(missing(qwen));
  expect(app.shows(`${model} >> text:上游未列出`)).toBe(false);
  expect(app.shows(missing('z-next'))).toBe(false);
  expect(app.spanStyle(`${missing('old')} >> text:模型已失效`).color).toBe(
    '#ff3b30ff',
  );
  const title = app.layout(`${model} >> text:old`)!;
  const status = app.layout(missing('old'))!;
  const star = app.layout(`${model} >> label:将 old 设为默认模型`)!;
  expect(status.x - (title.x + title.width)).toBe(8);
  expect(
    Math.abs(status.y + status.height / 2 - (title.y + title.height / 2)),
  ).toBeLessThanOrEqual(1);
  expect(status.x + status.width).toBeLessThan(star.x);
  expect(app.requests()).toHaveLength(1);
  await app.press('label:other，已启用');
  await app.waitUntil(() => app.requests().length === 2);
  await app.press(modelList);
  await app.waitFor('label:ok');
  expect(app.shows(clearMissing)).toBe(false);
  await app.press(modelDone);
  await app.press('label:magpie，已启用');
  await app.waitFor(missing(qwen));
  await app.press(modelList);
  await app.waitFor(clearMissing);
  expect(app.layout(clearMissing)!.x).toBeGreaterThan(
    app.layout('text:点击模型切换启用状态')!.x,
  );
  expect(app.layout(clearMissing)!.y).toBeLessThan(app.layout(modelSearch)!.y);
  await app.type(modelSearch, 'qwe');
  expect(app.shows(`label:${qwen}`)).toBe(false);
  const saved = () =>
    JSON.parse(app.storage()['vadu.config']).profiles[0].model;
  expect(saved()).toEqual(selected);
  await app.press(clearMissing);
  expect(app.shows(clearMissing)).toBe(false);
  await app.press(modelDone);
  expect(saved()).toEqual(['z-next', 'a-last']);
  expect(app.shows(`${model} >> label:默认模型 z-next`)).toBe(true);
  expect(app.requests()).toHaveLength(3);
});

test('成功拉取空列表后可以清掉全部已选模型，清理之前不自动保存', async () => {
  const app = await openProviders({
    storage: providerStorageWithKeys(
      provider('one', '测试', { model: ['old-default', 'old'] }),
    ),
    network: { 'https://example.com/v1/models': { body: { data: [] } } },
  });
  const saved = () =>
    JSON.parse(app.storage()['vadu.config']).profiles[0].model;
  await app.press(modelList);
  await app.waitFor(clearMissing);
  expect(saved()).toEqual(['old-default', 'old']);
  await app.press(clearMissing);
  expect(app.shows(clearMissing)).toBe(false);
  await app.press(modelDone);
  expect(app.shows(`${model} >> text:未选择模型`)).toBe(true);
  expect(saved()).toEqual([]);
});

test('刷新后只清理上游未列出的已选模型，保留展示上限外的模型和选择顺序', async () => {
  const selected = ['old-a', 'z-last', 'old-b', 'keep'];
  let lists = 0;
  const app = await openProviders({
    storage: providerStorageWithKeys(
      provider('one', '测试', { model: selected }),
    ),
    network: {
      'https://example.com/v1/models': () => {
        ++lists;
        if (lists === 2) return { error: 'offline' };
        const ids = ['keep', 'z-last'];
        if (lists === 3)
          ids.push(...Array.from({ length: 500 }, (_, i) => `a-${i}`));
        return { body: { data: ids.map((id) => ({ id })) } };
      },
    },
  });
  await app.press(modelList);
  await app.waitFor(clearMissing);
  expect(app.shows('label:old-a 模型已失效')).toBe(true);
  await app.press(modelRefresh);
  await app.waitFor(`${toast} >> text:无法完成服务商请求，请检查地址和网络。`);
  expect(app.shows(clearMissing)).toBe(false);
  await app.press(modelRefresh);
  await app.waitFor(clearMissing);
  const saved = () =>
    JSON.parse(app.storage()['vadu.config']).profiles[0].model;
  expect(saved()).toEqual(selected);
  await app.press(clearMissing);
  expect(app.shows(clearMissing)).toBe(false);
  await app.press(modelDone);
  expect(app.shows(`${model} >> label:默认模型 z-last`)).toBe(true);
  expect(saved()).toEqual(['z-last', 'keep']);
});

test('保存星标默认模型后，已打开的翻译窗同步选择和请求模型', async () => {
  const storage = providerStorageWithKeys(
    provider('1', 'test', { model: ['model-a', 'model-b', 'model-c'] }),
  );
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    width: 960,
    height: 800,
    host: {},
    storage,
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: { 'content-type': 'text/event-stream' },
        body: translationBody('译文'),
      },
    },
  });
  const picker = 'id:translation-model-1';
  const input = 'id:translation-source-input';
  const selected = (id: string) => `${picker} >> text:${id}`;
  const star = (id: string) => `${model} >> label:将 ${id} 设为默认模型`;
  const defaultA = `${model} >> label:默认模型 model-a`;
  const defaultB = `${model} >> label:默认模型 model-b`;
  const removeB = `${model} >> label:移除模型 model-b`;
  await app.press(category);
  await app.host.send('open-translate');
  await app.waitFor(selected('model-a'));
  await app.type(input, '示例');
  await app.host.send('open-settings');

  expect(app.shows(defaultA)).toBe(true);
  expect(app.accessibility(defaultA)?.pressed).toBe('true');
  expect(app.accessibility(star('model-b'))?.pressed).toBe('false');
  expect(app.layout(star('model-b'))!.x).toBeLessThan(app.layout(removeB)!.x);
  expect(app.layout(star('model-b'))!.y).toBe(app.layout(removeB)!.y);
  await app.press(star('model-b'));
  expect(app.shows(defaultA)).toBe(false);
  expect(app.shows(defaultB)).toBe(true);
  expect(app.accessibility(defaultB)?.pressed).toBe('true');
  expect(app.accessibility(star('model-a'))?.pressed).toBe('false');
  expect(JSON.parse(app.storage()['vadu.config']).profiles[0].model).toEqual([
    'model-b',
    'model-a',
    'model-c',
  ]);

  await app.host.send('hide-settings');
  await app.host.send('open-translate');
  await app.waitFor(selected('model-b'));
  await app.press(picker);
  await app.press('text:model-c');
  await app.waitFor(selected('model-c'));

  await app.host.send('open-settings');
  await app.press(star('model-a'));
  await app.host.send('open-translate');
  await app.waitFor(selected('model-a'));
  expect(app.value(input)).toBe('示例');

  await app.submit(input);
  await app.waitFor('id:translation-result-1 >> text:译文');
  const translations = app.requests().filter((req) => req.method === 'POST');
  expect(translations).toHaveLength(1);
  expect(JSON.parse(translations[0].body!).model).toBe('model-a');
});

test('已选模型可逐项移除，保存后写入配置', async () => {
  const storage = providerStorageWithKeys(
    provider('1', 'test', { model: ['model-a', 'model-b'] }),
  );
  const app = await openProviders({ height: 800, storage });
  const first = `${model} >> text:model-a`;
  const second = `${model} >> text:model-b`;
  const removeFirst = `${model} >> label:移除模型 model-a`;
  expect(app.layout(removeFirst)!.x).toBeGreaterThan(app.layout(first)!.x);
  expect(app.layout(second)!.y).toBeGreaterThan(app.layout(first)!.y);
  await app.press(removeFirst);
  expect(app.shows(first)).toBe(false);
  expect(app.shows(second)).toBe(true);
  expect(app.shows(`${model} >> label:默认模型 model-b`)).toBe(true);
  expect(JSON.parse(app.storage()['vadu.config']).profiles[0].model).toEqual([
    'model-b',
  ]);
  await app.press(`${model} >> label:移除模型 model-b`);
  expect(app.shows(`${model} >> text:未选择模型`)).toBe(true);
  expect(app.enabled(modelCheck)).toBe(true);
});

test('先填的草稿密钥可用于首次确认的地址，改址后须重新输入', async () => {
  const app = await openProviders({
    storage: {},
    height: 900,
    clock: {},
    network: { 'https://draft.example/v1/models': { body: { data: [] } } },
  });
  const initialStorage = app.storage();
  await app.press('label:新增翻译服务商');
  await app.type(keyInput, 'fake-unbound-key');
  await app.type(address, 'https://draft.example/v1');
  await app.press(modelList);
  await app.waitFor(`${toast} >> text:模型列表为空，可以手动输入模型 ID。`);
  expect(app.requests()[0].headers.authorization).toBe(
    'Bearer fake-unbound-key',
  );
  await app.press(modelDone);
  await app.clear(address);
  await app.type(address, 'https://other.example/v1');
  expect(app.value(keyInput)).toBe('');
  await app.press(modelList);
  expect(app.enabled(modelRefresh)).toBe(false);
  await app.press(modelDone);
  expect(app.requests()).toHaveLength(1);
  expect(app.storage()).toEqual(initialStorage);
});

for (const api of llmResponses) {
  test(`${api.title} 协议保存后可获取模型并检测连接`, async () => {
    const selector = 'id:provider-protocol';
    const anthropic = api.protocol === 'anthropic-messages';
    const nextPage = `${api.modelsUrl}?after_id=z-other-model`;
    const app = await openProviders({
      clock: {},
      height: 940,
      storage: providerStorageWithKeys(
        provider('1', '测试', {
          model: [],
          providerOptions: anthropic ? '{"max_tokens":512}' : '',
        }),
      ),
      network: {
        [api.modelsUrl]: {
          body: anthropic
            ? {
                data: [{ id: 'z-other-model', display_name: 'Other' }],
                has_more: true,
                last_id: 'z-other-model',
              }
            : api.models,
        },
        [nextPage]: { body: api.models },
        [api.completionRoute]: { body: api.completion },
      },
    });
    await app.press(selector);
    await app.press(`text:${api.title}`);
    await app.waitUntil(() => app.enabled(modelCheck));
    expect(JSON.parse(app.storage()['vadu.config']).profiles[0].protocol).toBe(
      api.protocol,
    );
    await app.press(modelCheck);
    await app.waitUntil(() => app.enabled(startCheck));
    await app.press(startCheck);
    await app.waitFor(`${checkDialog} >> text:模型 demo-model 可以正常对话。`);
    const [initial, ...requests] = app.requests();
    expect(initial.url).toBe('https://example.com/v1/models');
    expect(requests).toHaveLength(anthropic ? 3 : 2);
    expect(requests[0].headers).toMatchObject(api.auth);
    const check = requests.at(-1)!;
    expect(check.headers).toMatchObject(api.auth);
    const body = JSON.parse(check.body!);
    expect(body.model).toBe('demo-model');
    if (anthropic) {
      expect(requests[1].url).toBe(nextPage);
      expect(body.max_tokens).toBe(512);
    }
  });
}

test('检测弹窗可选择未启用的已获取模型并使用已保存的连接和密钥', async () => {
  const baseUrl = 'https://example.com/proxy/v1';
  const key = 'fake-test-key';
  let checks = 0;
  let lists = 0;
  const app = await openProviders({
    height: 900,
    reducedMotion: false,
    clock: {},
    storage: providerStorage(
      provider('1', 'test', {
        baseUrl,
        providerOptions: '{"max_tokens":1}',
        headers: '{"X-Profile":"test"}',
      }),
    ),
    network: {
      [`POST ${baseUrl}/chat/completions`]: () =>
        ++checks === 1
          ? { delay: 1000, body: { choices: [{ message: { content: 'OK' } }] } }
          : { status: 503, body: 'fake upstream details' },
      [`${baseUrl}/models`]: () => {
        ++lists;
        if (lists === 2) return { error: 'fake upstream details' };
        const ids =
          lists === 1 ? ['model-b', 'model-a', 'model-b', ''] : ['model-c'];
        return { body: { data: ids.map((id) => ({ id })) } };
      },
    },
  });
  expect(app.shows('label:保存密钥')).toBe(false);
  await app.type(keyInput, key);
  await app.keyboard.press('shift+tab');
  await app.waitFor('text:已保存 API Key');
  expect(app.shows('text:密钥在本机明文保存，不包含在配置备份中。')).toBe(true);
  expect(app.value(keyInput)).toBe(key);
  expect(app.storage()['vadu.config']).not.toContain(key);

  await app.clear(keyInput);
  await app.type(keyInput, 'invalid key');
  await app.press(modelCheck);
  expect(app.shows(checkDialog)).toBe(true);
  await app.waitUntil(() => app.enabled(checkSelect));
  expect(app.requests()).toHaveLength(1);
  expect(app.requests()[0]).toMatchObject({
    method: 'GET',
    url: `${baseUrl}/models`,
    headers: { authorization: `Bearer ${key}`, 'x-profile': 'test' },
  });
  expect(app.shows(`${checkSelect} >> text:demo-model`)).toBe(true);
  await app.press(checkSelect);
  await app.press('text:model-b');
  await app.press(startCheck);
  await app.waitFor(`${checkDialog} >> text:正在检测：model-b`);
  expect(app.enabled(checkSelect)).toBe(false);
  expect(app.enabled(cancelCheck)).toBe(true);
  await app.waitFor(`${checkDialog} >> text:模型 model-b 可以正常对话。`);
  expect(app.enabled(startCheck)).toBe(true);
  expect(app.requests()[1]).toMatchObject({
    method: 'POST',
    url: `${baseUrl}/chat/completions`,
    headers: { authorization: `Bearer ${key}`, 'x-profile': 'test' },
  });
  expect(JSON.parse(app.requests()[1].body!)).toEqual({
    model: 'model-b',
    enable_thinking: false,
    thinking: { type: 'disabled' },
    reasoning_effort: 'none',
    reasoning: { effort: 'none' },
    chat_template_kwargs: { enable_thinking: false },
    temperature: 0.3,
    max_tokens: 1,
    stream: false,
    messages: [{ role: 'user', content: 'Reply with OK.' }],
  });

  await app.press(cancelCheck);
  await app.waitUntil(() => !app.shows(checkDialog));
  expect(app.shows(`${model} >> text:demo-model`)).toBe(true);
  expect(app.shows(`${model} >> text:model-b`)).toBe(false);
  await app.press(modelList);
  await app.waitFor('label:model-b');
  await app.waitUntil(() => app.enabled(modelRefresh));
  expect(lists).toBe(1);
  await app.press(clearMissing);
  await app.type(modelSearch, 'MODEL-B');
  expect(app.shows('label:model-a')).toBe(false);
  await app.keyboard.press('enter');
  expect(app.shows(modelSearch)).toBe(true);
  await app.press(modelDone);
  expect(app.shows(modelSearch)).toBe(false);
  expect(app.shows(`${model} >> text:model-b`)).toBe(true);
  await app.press(modelCheck);
  expect(app.shows(`${checkSelect} >> text:model-b`)).toBe(true);
  await app.press(startCheck);
  await app.waitFor(`${checkDialog} >> text:服务商暂时不可用，请稍后重试。`);
  expect(app.texts().join(' ')).not.toContain('fake upstream details');
  expect(app.enabled(startCheck)).toBe(true);
  expect(JSON.parse(app.requests()[2].body!).model).toBe('model-b');
  await app.press('label:关闭模型检测');
  await app.waitUntil(() => !app.shows(checkDialog));
  expect(JSON.parse(app.storage()['vadu.config']).profiles[0].model).toEqual([
    'model-b',
  ]);
  await app.press(modelList);
  expect(app.value(modelSearch)).toBe('');
  await app.press(modelRefresh);
  await app.waitFor(`${toast} >> text:无法完成服务商请求，请检查地址和网络。`);
  expect(app.texts().join(' ')).not.toContain('fake upstream details');
  expect(app.shows('label:model-b')).toBe(false);
  expect(app.shows('label:核对本机公开列表')).toBe(false);
  await app.press(modelRefresh);
  await app.waitFor('label:model-c');
  expect(app.shows('label:model-b')).toBe(false);
  expect(app.shows(clearMissing)).toBe(true);
  await app.keyboard.press('escape');
  expect(app.shows(modelSearch)).toBe(false);
  expect(app.shows(`${model} >> text:model-b`)).toBe(true);

  await app.clear(address);
  await app.type(address, 'https://different.example/v1');
  expect(app.enabled(keyInput)).toBe(true);
  await app.press(modelList);
  expect(app.enabled(modelRefresh)).toBe(false);
  expect(lists).toBe(3);
  expect(JSON.parse(app.storage()['vadu.secret.1'])).toEqual({
    base_url: baseUrl,
    key,
  });
});

test('未启用模型时也能检测选中的单个模型', async () => {
  const storage = providerStorageWithKeys(provider('1', 'test', { model: [] }));
  const baseUrl = 'https://example.com/v1';
  const app = await openProviders({
    storage,
    height: 400,
    clock: {},
    network: {
      [`${baseUrl}/models`]: {
        body: { data: [{ id: 'model-a' }, { id: 'model-b' }] },
      },
      [`POST ${baseUrl}/chat/completions`]: {
        body: { choices: [{ message: { content: 'OK' } }] },
      },
    },
  });
  await app.press(modelCheck);
  await app.waitUntil(() => app.enabled(startCheck));
  expect(app.shows(`${checkDialog} >> label:检测所有模型`)).toBe(false);
  await app.press(checkSelect);
  await app.waitFor('text:model-b');
  await app.press('text:model-b');
  await app.press(startCheck);
  await app.waitFor(`${checkDialog} >> text:模型 model-b 可以正常对话。`);
  expect(app.requests()).toHaveLength(2);
  expect(JSON.parse(app.requests()[1].body!).model).toBe('model-b');
  await app.keyboard.press('escape');
  await app.waitUntil(() => !app.shows(checkDialog));
  expect(app.storage()).toEqual(storage);
});

test('模型检测拒绝缺少正文的响应', async () => {
  const storage = providerStorageWithKeys(provider('1', 'test'));
  const baseUrl = 'https://example.com/v1';
  const app = await openProviders({
    clock: {},
    storage,
    network: {
      [`${baseUrl}/models`]: {
        body: { data: [{ id: 'demo-model' }] },
      },
      [`POST ${baseUrl}/chat/completions`]: { body: { choices: [{}] } },
    },
  });
  await app.press(modelCheck);
  await app.waitUntil(() => app.enabled(startCheck));
  await app.press(startCheck);
  await app.waitFor(
    `${checkDialog} >> text:服务商返回的响应格式无效或不完整。`,
  );
  expect(app.enabled(startCheck)).toBe(true);
  expect(app.storage()).toEqual(storage);
});

test('模型查询需要当前地址的密钥，并限制响应大小和等待时间', async () => {
  const baseUrl = 'https://new.example/v1';
  const models = { data: [{ id: 'demo-model' }] };
  let requests = 0;
  const app = await openProviders({
    height: 900,
    clock: {},
    storage: {
      ...providerStorage(provider('1', 'test', { baseUrl, model: [] })),
      'vadu.secret.1': JSON.stringify({
        base_url: 'https://old.example/v1',
        key: 'fake-old-key',
      }),
    },
    network: {
      [`${baseUrl}/models`]: () =>
        ++requests === 1
          ? { body: JSON.stringify(models) + ' '.repeat(1024 * 1024) }
          : { body: models, delay: 30_000 },
    },
  });
  const originalStorage = app.storage();
  await app.press(modelList);
  await app.waitFor(
    'text:无法核对已选模型。请在设置中为此服务商填写 API Key。',
  );
  expect(app.requests()).toEqual([]);
  expect(app.storage()).toEqual(originalStorage);
  await app.press(modelDone);
  await app.type(keyInput, 'fake-current-address-key');
  await app.keyboard.press('shift+tab');
  await app.waitFor('text:已保存 API Key');
  await app.press(modelList);
  await app.waitFor(`${toast} >> text:服务商返回的响应格式无效或不完整。`);
  expect(app.requests()[0].headers.authorization).toBe(
    'Bearer fake-current-address-key',
  );
  expect(app.shows('label:demo-model')).toBe(false);

  await app.press(modelRefresh);
  await app.wait(25_000);
  await app.waitFor(`${toast} >> text:服务商响应超时，请重试。`);
  expect(app.requests()).toHaveLength(2);
  expect(app.shows('label:demo-model')).toBe(false);
});

test('取消弹窗或隐藏设置窗口中止模型检测，恢复后可立即重试', async () => {
  let attempts = 0;
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    width: 960,
    height: 800,
    storage: seededWithKeys,
    host: {},
    clock: {},
    network: {
      'https://example.com/v1/models': {
        body: { data: [{ id: 'demo-model' }, { id: 'other-model' }] },
      },
      'POST https://example.com/v1/chat/completions': () =>
        ++attempts < 3
          ? { delay: 2000, status: 503 }
          : { body: { choices: [{ message: { content: 'OK' } }] } },
    },
  });
  await app.press(category);
  await app.press(modelCheck);
  await app.waitUntil(() => app.enabled(startCheck));
  await app.press(startCheck);
  await app.waitUntil(() => attempts === 1);
  await app.press(cancelCheck);
  await app.waitUntil(() => !app.shows(checkDialog));
  await app.waitUntil(() => app.enabled(modelCheck), { timeout: 500 });

  await app.press(modelCheck);
  await app.press(startCheck);
  await app.waitUntil(() => attempts === 2);
  const main = app.window('main');
  await app.host.send('hide-settings');
  expect(main.state()).toMatchObject({ visible: false });
  await app.host.send('open-settings');
  expect(main.state()).toMatchObject({ visible: true });
  await app.waitFor(modelCheck, { timeout: 500 });
  await app.waitUntil(() => !app.shows(checkDialog));
  expect(app.enabled(modelCheck)).toBe(true);
  await app.press(modelCheck);
  await app.press(startCheck);
  const success = `${checkDialog} >> text:模型 demo-model 可以正常对话。`;
  await app.waitFor(success);
  await app.wait(2000);
  expect(app.shows(success)).toBe(true);
  expect(app.requests().map((r) => r.method)).toEqual([
    'GET',
    'POST',
    'POST',
    'GET',
    'POST',
  ]);
});

for (const failingKey of ['vadu.config', 'vadu.secret.1']) {
  test(`更换连接时 ${failingKey} 写入失败，保留原地址和密钥，重试后生效`, async () => {
    const storage: Record<string, string> = { ...seededWithKeys };
    const baseUrl = 'https://other.example/v1';
    const key = 'fake-new-key';
    let fail = true;
    const app = await openProviders({
      modules: {
        nsh: {
          'Storage.getItem': (key: string) => storage[key] ?? null,
          'Storage.setItem': (key: string, value: string) => {
            if (fail && key === failingKey) throw new Error('private details');
            storage[key] = value;
          },
        },
      },
      network: {
        [`${baseUrl}/models`]: { body: { data: [{ id: 'new-model' }] } },
      },
    });
    await app.clear(address);
    await app.type(address, baseUrl);
    await app.type(keyInput, key);
    await app.waitFor(`${toast} >> text:请填写 API Key。`);
    expect(storage).toEqual(seededWithKeys);
    await app.keyboard.press('shift+tab');
    const error =
      failingKey === 'vadu.config'
        ? '服务商修改未保存，请重试。'
        : '无法保存 API Key，请重新输入后再试。';
    await app.waitFor(`${toast} >> text:${error}`);
    expect(app.value(keyInput)).toBe('');
    expect(app.value(address)).toBe(baseUrl);
    expect(storage).toEqual(seededWithKeys);
    expect(app.shows('text:private details')).toBe(false);

    fail = false;
    await app.type(keyInput, key);
    await app.keyboard.press('shift+tab');
    await app.waitFor('text:已保存 API Key');
    expect(JSON.parse(storage['vadu.config']).profiles[0].baseUrl).toBe(
      baseUrl,
    );
    await app.press(modelList);
    await app.waitFor('label:new-model');
    expect(app.requests()[0].url).toBe('https://example.com/v1/models');
    expect(app.requests()[1]).toMatchObject({
      url: `${baseUrl}/models`,
      headers: { authorization: `Bearer ${key}` },
    });
  });
}

test('删除配置写入失败时恢复原密钥，重试后清除服务商及密钥', async () => {
  const storage: Record<string, string> = { ...seededWithKeys };
  let fail = true;
  const app = await openProviders({
    modules: {
      nsh: {
        'Storage.getItem': (key: string) => storage[key] ?? null,
        'Storage.setItem': (key: string, value: string) => {
          if (fail && key === 'vadu.config') throw new Error('private details');
          storage[key] = value;
        },
        'Storage.removeItem': (key: string) => {
          delete storage[key];
        },
      },
    },
  });
  await app.press('label:删除');
  await app.press('id:delete-confirmation >> label:确认删除');
  await app.waitFor(`${toast} >> text:操作失败，请重试。`);
  expect(storage).toEqual(seededWithKeys);

  await app.waitUntil(() => !app.shows('id:delete-confirmation'));
  fail = false;
  await app.press('label:删除');
  await app.press('id:delete-confirmation >> label:确认删除');
  expect(
    JSON.parse(storage['vadu.config']).profiles.map(
      (profile: { id: string }) => profile.id,
    ),
  ).not.toContain('1');
  expect(storage['vadu.secret.1']).toBeUndefined();
});

test('损坏的密钥提示重新输入并保留存储内容', async () => {
  const storage = {
    ...seeded,
    'vadu.secret.1': JSON.stringify({
      base_url: 'https://example.com/v1',
      key: 'key with spaces',
    }),
  };
  const app = await openProviders({ height: 900, storage });
  await app.waitUntil(() => app.shows('text:API Key 数据损坏，请重新输入。'));
  expect(app.value(keyInput)).toBe('');
  expect(app.storage()).toEqual(storage);
});

test('高级选项可折叠，保存后随服务商恢复', async () => {
  const app = await openProviders({ height: 940, storage: seededWithKeys });
  const optionsJson = '{\n  "enable_thinking": false\n}';
  const headersJson = '{\n  "X-Client": "vadu"\n}';
  for (const field of [temperature, providerOptions, headers]) {
    expect(app.shows(field)).toBe(false);
  }
  await app.press(advanced);
  const trigger = app.layout(advanced)!;
  const fields = app.layout('id:provider-advanced-fields')!;
  const inset = fields.x - trigger.x;
  expect(inset).toBeGreaterThan(0);
  expect(trigger.x + trigger.width - (fields.x + fields.width)).toBe(inset);
  expect(app.texts()).toContain(optionsJson);
  expect(app.texts()).toContain(headersJson);
  expect(app.value(temperature)).toBe('0.3');
  await app.clear(temperature);
  await app.type(temperature, '0');
  await app.paste(providerOptions, { text: optionsJson });
  await app.paste(headers, { text: headersJson });

  await app.press(advanced);
  expect(app.shows(providerOptions)).toBe(false);
  await app.press(advanced);
  expect(app.value(providerOptions)).toBe(optionsJson);
  expect(JSON.parse(app.storage()['vadu.config']).profiles[0].temperature).toBe(
    0,
  );

  await app.press('label:aaa，已启用');
  await app.press(advanced);
  expect(app.value(temperature)).toBe('0.3');
  expect(app.value(providerOptions)).toBe('');
  expect(app.value(headers)).toBe('');
  await app.press('label:test，已启用');
  await app.press(advanced);
  expect(app.value(temperature)).toBe('0');
  expect(app.value(providerOptions)).toBe(optionsJson);
  expect(app.value(headers)).toBe(headersJson);
  await app.clear(temperature);
  await app.type(temperature, '1');
  await app.keyboard.press('tab');
  expect(JSON.parse(app.storage()['vadu.config']).profiles[0].temperature).toBe(
    1,
  );
  await app.clear(temperature);
  await app.keyboard.press('tab');
  expect(app.value(temperature)).toBe('0.3');
  const saved = JSON.parse(app.storage()['vadu.config']).profiles[0];
  expect(saved.temperature).toBe(0.3);
  expect(saved.providerOptions).toBe(optionsJson);
});

test('高级选项格式不合法时保留草稿并拒绝保存', async () => {
  const app = await openProviders({ height: 940 });
  const cases = [
    [temperature, '1.1', '温度须为 0 到 1 之间的数字。'],
    [temperature, '-0.1', '温度须为 0 到 1 之间的数字。'],
    [providerOptions, '{', '服务商选项须为有效的 JSON 对象。'],
    [providerOptions, '[]', '服务商选项须为有效的 JSON 对象。'],
    [
      headers,
      '{"X-Client": 42}',
      '请求头名称须符合 HTTP 格式，值须为单行字符串。',
    ],
    [headers, '{"authorization": "demo"}', '请求头不能包含认证或凭据字段。'],
  ];
  for (const [field, value, message] of cases) {
    await app.press(advanced);
    if (field === temperature) await app.clear(field);
    await app.paste(field, { text: value });
    await app.type(name, '');
    await app.waitFor(`${toast} >> text:${message}`);
    expect(app.value(field)).toBe(value);
    await app.press('label:aaa，已启用');
    await app.press('label:test，已启用');
    expect(app.value(name)).toBe('test');
  }
  expect(app.storage()).toEqual(seeded);
});

test('Tab 逐行聚焦服务商，Enter 和 Space 选择整行', async () => {
  const app = await openProviders();
  expect(app.shows('id:provider-row-2 >> id:provider-grip-2')).toBe(true);
  await app.type('label:搜索服务商', ' ');
  await app.keyboard.press('tab'); // 筛选按钮
  await app.keyboard.press('tab'); // 第一个服务商
  await app.keyboard.press('tab'); // 第二个服务商
  expect(app.value(name)).toBe('test');
  await app.keyboard.press('enter');
  expect(app.value(name)).toBe('aaa');
  await app.keyboard.press('shift+tab');
  await app.keyboard.press('space');
  expect(app.value(name)).toBe('test');
});

test('服务商列表与详情的滚动区为焦点环留白，宽窄布局保持对齐', async () => {
  const app = await openProviders();
  for (const width of [960, 600, compactViewportWidth]) {
    await app.setViewport(width, 620);
    const row = app.layout('id:provider-row-1')!;
    const search = app.layout('label:服务商搜索与筛选')!;
    const field = app.layout(name)!;
    const editor = app.layout('id:provider-editor-scroll')!;
    expect(row.x).toBe(search.x);
    expect(row.width).toBe(search.width);
    for (const [control, scroll] of [
      [row, app.layout(list)!],
      [field, editor],
      [app.layout(advanced)!, editor],
    ]) {
      expect(control.x - scroll.x).toBe(4);
      expect(scroll.x + scroll.width - (control.x + control.width)).toBe(4);
    }
    if (width === compactViewportWidth) expect(field.x).toBe(row.x);
    else expect(field.x - (row.x + row.width)).toBe(16);
  }
});

test('列表只显示一个服务商时移除手柄占位，图标和名称保持靠左', async () => {
  const app = await openProviders();
  const title = 'id:provider-row-1 >> text:test';
  const originalX = app.layout(title)!.x;
  await app.type('label:搜索服务商', 'test');
  expect(app.shows('id:provider-grip-1')).toBe(false);
  const row = app.layout('id:provider-row-1')!;
  const label = app.layout(title)!;
  expect(label.x - row.x).toBe(4 + 16 + 8);
  await app.clear('label:搜索服务商');
  expect(app.shows('id:provider-grip-1')).toBe(true);
  expect(app.layout(title)!.x).toBe(originalX);
});

test('服务商可用手柄排序，拖动保留编辑草稿', async () => {
  const app = await openProviders();
  const order = () =>
    app.texts().filter((text) => ['test', 'test 草稿', 'aaa'].includes(text));
  expect(order()).toEqual(['test', 'aaa']);
  await app.type(name, ' 草稿');

  await app.drag('id:provider-row-2', { x: 0, y: -44 });
  await app.drag('id:provider-grip-2', { x: 0, y: -10 });
  expect(order()).toEqual(['test', 'aaa']);
  expect(app.value(name)).toBe('test 草稿');
  await app.drag('id:provider-grip-2', { x: 0, y: -44 });
  expect(order()).toEqual(['aaa', 'test']);
  expect(app.value(name)).toBe('test 草稿');

  await app.press('id:settings-general');
  await app.press(category);
  expect(order()).toEqual(['aaa', 'test 草稿']);
});

test('筛选后拖拽排序保留隐藏服务商的位置', async () => {
  const app = await openProviders({
    height: 800,
    storage: providerStorage(
      provider('1', 'test'),
      provider('2', 'aaa'),
      provider('3', 'test-plus'),
    ),
  });
  const search = 'label:搜索服务商';
  await app.type(search, 'test');
  await app.drag('id:provider-grip-3', { x: 0, y: -44 });
  await app.clear(search);
  expect(
    app.texts().filter((text) => ['test', 'aaa', 'test-plus'].includes(text)),
  ).toEqual(['test-plus', 'aaa', 'test']);
});

test('服务商深浅配色可读，缩小窗口后列表滚动不影响搜索和新增', async () => {
  const app = await openProviders({ colorScheme: 'light' });
  expect(app.spanStyle('text:名称').color).toBe('#000000ff');
  await app.setColorScheme('dark');
  expect(app.spanStyle('text:名称').color).toBe('#ffffffff');

  const search = 'label:搜索服务商';
  const add = 'label:新增翻译服务商';
  expect(app.shows(`${list} >> id:provider-row-1`)).toBe(true);
  for (const control of [search, filter, add]) {
    expect(app.shows(`${list} >> ${control}`)).toBe(false);
  }

  await app.setViewport(compactViewportWidth, 300);
  await app.scroll(list, 500);
  await app.type(search, 'aaa');
  expect(app.shows(`${list} >> id:provider-row-2`)).toBe(true);
  expect(app.shows(`${list} >> id:provider-row-1`)).toBe(false);
  await app.press(add);
  const editor = 'id:provider-editor-scroll';
  await app.scroll(editor, 700);
  await app.press('label:保存服务商');
  await app.scroll(editor, -700);
  expect(app.shows('text:请填写名称和接口地址。')).toBe(true);
});

test('API Key 写入 NSH Storage 独立键，不进入普通配置', async () => {
  const key = 'fake-test-key';
  const app = await open('./fixtures/SettingsApp.tsx', {
    platform: 'macos',
    width: 960,
    height: 800,
    storage: providerStorage(provider('1', 'test')),
  });
  await reopenSettings(app);
  await app.press(category);
  await app.waitUntil(() => app.shows('text:未设置 API Key'));
  await app.type(keyInput, key);
  await app.press('label:显示密钥');
  expect(app.shows('label:隐藏密钥')).toBe(true);
  expect(app.storage()['vadu.secret.1']).toBeUndefined();
  await app.keyboard.press('shift+tab');
  await app.waitUntil(() => app.shows('text:已保存 API Key'));
  expect(app.shows('label:显示密钥')).toBe(true);
  const stored = app.storage();
  expect(JSON.parse(stored['vadu.secret.1']).key).toBe(key);
  expect(stored['vadu.config']).not.toContain(key);
  expect(app.value(keyInput)).toBe(key);
  await app.press('label:显示密钥');
  expect(app.value(keyInput)).toBe(key);
  await app.press('label:隐藏密钥');
  expect(app.value(keyInput)).toBe(key);
  await app.clear(keyInput);
  await app.keyboard.press('shift+tab');
  await app.waitFor(`${toast} >> text:请填写 API Key。`);
  await app.waitUntil(() => app.value(keyInput) === key);
  expect(app.storage()).toEqual(stored);
  await app.clear(address);
  expect(app.value(keyInput)).toBe('');
  expect(app.enabled('label:显示密钥')).toBe(false);
});

test('通用设置中的工具模型显示未配置状态和可访问选择器', async () => {
  const app = await openProviders({ storage: {} });
  expect(app.shows('label:工具模型')).toBe(false);
  await app.press(general);
  await app.waitFor('id:utility-model-settings');
  await app.waitUntil(() => app.enabled(utilityModel));
  expect(app.accessibility(utilityModel)?.name).toBe('选择工具模型');
  expect(app.shows(`${utilityModel} >> text:未启用`)).toBe(true);
  expect(app.shows('id:utility-model-empty')).toBe(true);
});

test('工具模型选择器在宽窗口靠右，窄窗口下换行', async () => {
  const model = 'raccoon/sn-sensenova-6-8-flash-lite';
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    width: 960,
    height: 620,
    reducedMotion: true,
    storage: providerStorage(provider('tool', '分类服务', { model: [model] })),
  });
  await app.press(general);
  await app.press(utilityModel);
  await app.press(`text:分类服务 · ${model}`);
  await app.waitFor(`${utilityModel} >> text:分类服务 · ${model}`);

  const title = `${utilityStatus} >> text:工具模型`;
  const label = app.layout(title)!;
  const trigger = app.layout(utilityModel)!;
  expect(trigger.x).toBeGreaterThan(label.x + label.width);
  expect(trigger.y).toBeLessThan(label.y + label.height);

  await app.setViewport(compactViewportWidth, 620);
  const compact = app.layout(utilityModel)!;
  const compactLabel = app.layout(title)!;
  const page = app.layout(utilityStatus)!;
  expect(compact.y).toBeGreaterThan(compactLabel.y + compactLabel.height);
  expect(compact.x + compact.width).toBeLessThan(page.x + page.width);
});

test('工具模型只列出已启用服务商的模型，支持斜杠并保存结构化引用', async () => {
  const storage = providerStorage(
    provider('fast', 'Fast', {
      model: ['vendor/fast-small', 'plain'],
    }),
    provider('off', '停用', { enabled: false, model: ['off-model'] }),
    provider('tool', '分类服务', {
      model: ['tool-model'],
    }),
  );
  const app = await openProviders({ storage });
  expect(app.shows('label:参与浮窗翻译')).toBe(false);
  await app.press(general);
  await app.waitUntil(() => app.enabled(utilityModel));
  await app.press(utilityModel);
  expect(app.shows('text:Fast · vendor/fast-small')).toBe(true);
  expect(app.shows('text:分类服务 · tool-model')).toBe(true);
  expect(app.shows('text:停用 · off-model')).toBe(false);
  await app.press('text:Fast · vendor/fast-small');
  await app.waitUntil(
    () =>
      JSON.parse(app.storage()['vadu.config']).settings.utilityModel?.model ===
      'vendor/fast-small',
  );
  expect(
    JSON.parse(app.storage()['vadu.config']).settings.utilityModel,
  ).toEqual({ profileId: 'fast', model: 'vendor/fast-small' });
  expect(app.shows(`${utilityModel} >> text:Fast · vendor/fast-small`)).toBe(
    true,
  );

  const reopened = await openProviders({ storage: app.storage() });
  await reopened.press(general);
  await reopened.waitFor(`${utilityModel} >> text:Fast · vendor/fast-small`);

  await app.press(utilityModel);
  await app.press('text:未启用');
  await app.waitUntil(
    () =>
      JSON.parse(app.storage()['vadu.config']).settings.utilityModel === null,
  );
  expect(app.shows(`${utilityModel} >> text:未启用`)).toBe(true);
});

test('工具模型保存失败时显示错误并保留原选择', async () => {
  const storage: Record<string, string> = providerStorage(
    provider('1', 'test', { model: ['vendor/fast-small'] }),
  );
  let fail = true;
  const app = await openProviders({
    storage,
    modules: {
      nsh: {
        'Storage.getItem': (key: string) => storage[key] ?? null,
        'Storage.setItem': (key: string, value: string) => {
          if (fail) throw new Error('private storage detail');
          storage[key] = value;
        },
      },
    },
  });
  await app.press(general);
  await app.waitUntil(() => app.enabled(utilityModel));
  await app.press(utilityModel);
  await app.press('text:test · vendor/fast-small');
  await app.waitFor('text:工具模型设置未保存，请重试。');
  expect(app.shows('text:private storage detail')).toBe(false);
  expect(app.shows(`${utilityModel} >> text:未启用`)).toBe(true);
  expect(JSON.parse(storage['vadu.config']).settings.utilityModel).toBeNull();

  fail = false;
  await app.press(utilityModel);
  await app.press('text:test · vendor/fast-small');
  await app.waitUntil(
    () =>
      JSON.parse(storage['vadu.config']).settings.utilityModel?.profileId ===
      '1',
  );
  expect(app.shows('text:工具模型设置未保存，请重试。')).toBe(false);
  expect(JSON.parse(storage['vadu.config']).settings.utilityModel).toEqual({
    profileId: '1',
    model: 'vendor/fast-small',
  });
});

test('切换服务商后按最新配置保存各模型的思考参数，迟到的写入同步回界面', async () => {
  const app = await open('./fixtures/ProviderQueue.tsx', {
    platform: 'macos',
    width: 960,
    height: 1050,
    host: {},
    storage: providerStorageWithKeys(
      provider('1', '代理', {
        model: ['__proto__', 'constructor', 'Alpha', 'alpha'],
      }),
      provider('2', '另一家'),
    ),
  });
  const saved = () =>
    JSON.parse(app.storage()['vadu.config']).profiles[0].modelThinking;
  await app.waitFor(advanced);
  await app.press(advanced);
  await app.host.send('hold', null);
  await app.press('label:__proto__ 的思考参数');
  await app.press('text:高 · high');
  await app.press('label:另一家，已启用');
  await app.press('label:代理，已启用');
  await app.press(advanced);
  expect(saved()).toBeUndefined();
  await app.press('label:constructor 的思考参数');
  await app.press('text:低 · low');
  await app.host.send('release', null);
  await app.waitFor('text:高 · high');
  await app.waitFor('text:低 · low');
  for (const [id, choice] of [
    ['Alpha', '不添加参数'],
    ['alpha', '中 · medium'],
  ]) {
    await app.press('label:' + id + ' 的思考参数');
    await app.press('text:' + choice);
  }
  await app.waitUntil(() => saved()?.alpha === 'medium');
  expect(saved()).toEqual({
    ['__proto__']: 'high',
    constructor: 'low',
    Alpha: 'default',
    alpha: 'medium',
  });
});

test('新建服务商的模型移除后重新添加不恢复旧档位', async () => {
  const app = await openProviders({
    height: 1060,
    storage: {},
    network: {
      'https://draft.example/v1/models': { body: { data: [{ id: 'alpha' }] } },
    },
  });
  await app.press('id:providers-empty >> label:新增翻译服务商');
  await app.type(name, '新服务商');
  await app.type(address, 'https://draft.example/v1');
  await app.type(keyInput, 'fixture-key');
  async function add() {
    await app.press(modelList);
    await app.waitFor('label:alpha');
    await app.press('label:alpha');
    await app.press(modelDone);
    await app.waitUntil(() => !app.shows(modelDrawer));
  }
  await add();
  await app.press(advanced);
  await app.press('label:alpha 的思考参数');
  await app.press('text:高 · high');
  await app.press(model + ' >> label:移除模型 alpha');
  await add();
  await app.waitFor('text:组合关闭（默认）');
  await app.press('label:保存服务商');
  await app.waitFor('label:新服务商，已启用');
  const profile = JSON.parse(app.storage()['vadu.config']).profiles[0];
  expect(profile.model).toEqual(['alpha']);
  expect(profile.modelThinking).toBeUndefined();
});

test('按模型能力匹配显示实际预设、未收录和冲突，手填参数优先', async () => {
  const app = await openProviders({
    height: 1080,
    storage: providerStorageWithKeys(
      provider('1', '代理', {
        model: ['o3', 'custom/not-listed', 'kimi-k2.5'],
        modelThinking: {
          o3: 'auto',
          'custom/not-listed': 'auto',
          'kimi-k2.5': 'auto',
        },
      }),
    ),
  });
  await app.press(advanced);
  await app.waitFor('text:目录未收录，沿用接口默认值');
  expect(app.shows('text:目录记录不一致，沿用接口默认值')).toBe(true);
  expect(app.texts().join('')).toContain('reasoning_effort');
  await app.paste(providerOptions, { text: '{"reasoning_effort":"high"}' });
  await app.waitFor('text:服务商选项已指定思考参数，优先于下列所有模型预设。');
  expect(app.shows('text:目录未收录，沿用接口默认值')).toBe(false);
});

test('高级选项按模型保存思考设置，重排不串用，删除和恢复默认清除覆盖', async () => {
  const app = await openProviders({
    height: 1060,
    storage: providerStorageWithKeys(
      provider('1', '代理', { model: ['first', 'second'] }),
    ),
  });
  const current = () => JSON.parse(app.storage()['vadu.config']).profiles[0];
  await app.press(advanced);
  expect(app.shows('label:模型服务商类型')).toBe(false);
  const first = 'label:first 的思考参数';
  const second = 'label:second 的思考参数';
  await app.press(first);
  await app.press('text:低 · low');
  await app.waitUntil(() => current().modelThinking?.first === 'low');
  await app.press(second);
  await app.press('text:不添加参数');
  await app.waitUntil(() => current().modelThinking?.second === 'default');
  await app.press(`${model} >> label:将 second 设为默认模型`);
  await app.waitUntil(() => current().model[0] === 'second');
  expect(current().modelThinking).toEqual({ first: 'low', second: 'default' });
  await app.press(`${model} >> label:移除模型 second`);
  await app.waitUntil(() => current().model.length === 1);
  expect(current().modelThinking).toEqual({ first: 'low' });
  await app.press(first);
  await app.press('text:组合关闭（默认）');
  await app.waitUntil(() => current().modelThinking === undefined);
});

test('模型列表较长时可以筛选，保存失败保留原档位，重试只更新匹配模型', async () => {
  const models = Array.from(
    { length: 20 },
    (_, index) => `Vendor/model-${index}`,
  );
  const target = models[19];
  const storage: Record<string, string> = providerStorage(
    provider('1', '模型库', {
      model: models,
      modelThinking: { [models[0]]: 'default', [target]: 'low' },
    }),
  );
  let fail = true;
  const app = await openProviders({
    height: 1050,
    modules: {
      nsh: {
        'Storage.getItem': (key: string) => storage[key] ?? null,
        'Storage.setItem': (key: string, value: string) => {
          if (fail) throw new Error('mock');
          storage[key] = value;
        },
      },
    },
  });
  const query = 'label:筛选思考设置中的模型';
  const selector = `label:${target} 的思考参数`;
  const saved = () =>
    JSON.parse(storage['vadu.config']).profiles[0].modelThinking;
  await app.press(advanced);
  await app.type(query, 'missing');
  await app.waitFor('text:没有匹配的模型');
  await app.clear(query);
  await app.type(query, target.toLowerCase());
  await app.waitFor(selector);
  expect(app.shows(`label:${models[0]} 的思考参数`)).toBe(false);
  await app.press(selector);
  await app.press('text:高 · high');
  await app.waitFor(`${toast} >> text:服务商修改未保存，请重试。`);
  expect(saved()[target]).toBe('low');
  expect(app.shows('text:低 · low')).toBe(true);
  fail = false;
  await app.press(selector);
  await app.press('text:高 · high');
  await app.waitUntil(() => saved()[target] === 'high');
  await app.clear(query);
  expect(saved()).toEqual({ [models[0]]: 'default', [target]: 'high' });
});

test('全局关闭时保留模型选择并标记预设暂不生效', async () => {
  const storage = providerStorageWithKeys(
    provider('1', '代理', { model: ['o3'], modelThinking: { o3: 'auto' } }),
  );
  const config = JSON.parse(storage['vadu.config']);
  config.settings.general.thinkingStrategy = 'default';
  const app = await openProviders({
    height: 1000,
    storage: { ...storage, 'vadu.config': JSON.stringify(config) },
  });
  await app.press(advanced);
  await app.waitFor(
    'text:通用设置已关闭「尽量关闭模型思考」，下列预设暂不生效。',
  );
  expect(app.texts().join('')).not.toContain('reasoning_effort');
  expect(app.shows('text:按模型能力匹配')).toBe(true);
});
