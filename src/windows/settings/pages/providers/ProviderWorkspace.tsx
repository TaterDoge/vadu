import { Scroll, signal, View } from 'nsh';

import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';

import { KubaiIcon } from '../../../../components/KubaiIcon';
import {
  createProviderWorkspaceStore,
  ProviderWorkspaceContext,
} from './provider-workspace-store';
import { ProviderEditor } from './ProviderEditor';
import { ProviderList } from './ProviderList';

export function ProviderWorkspace(props: { startWithEditor?: boolean }) {
  const workspace = createProviderWorkspaceStore();
  // 引导页直接进入新建表单，避免矮窗口下空状态的新增按钮被裁切。
  if (props.startWithEditor && !workspace.hasProfiles()) workspace.add();
  const compact = signal(false);

  return (
    <ProviderWorkspaceContext.Provider value={workspace}>
      <View
        class="min-h-0 min-w-0 flex-1 gap-2"
        classList={{ 'flex-row': !compact() }}
        onLayout={({ bounds }) => compact.set(bounds.size.width < 440)}
      >
        <If when={workspace.hasProfiles()}>
          <ProviderList compact={compact()} />
        </If>
        <If
          when={workspace.hasProfiles() || Boolean(workspace.selectedId())}
          else={<ProviderEmptyState onAdd={workspace.add} />}
        >
          <Scroll
            scrollbar={false}
            testID="provider-editor-scroll"
            class="min-h-0 min-w-0 flex-1 p-1"
            contentClass="grow"
          >
            <If when={!workspace.selectedId()}>
              <ProviderPickerEmptyState />
            </If>
            {/* 按 ID 挂载，切换时清理编辑状态，排序时保留草稿。 */}
            <Each of={workspace.selectedId() ? [workspace.selectedId()] : []}>
              {(id) => <ProviderEditor profileId={id()} />}
            </Each>
          </Scroll>
        </If>
      </View>
    </ProviderWorkspaceContext.Provider>
  );
}

function ProviderEmptyState(props: { onAdd: () => void }) {
  return (
    <Empty testID="providers-empty">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <KubaiIcon name="server" size={24} />
        </EmptyMedia>
        <EmptyTitle>暂无翻译服务商</EmptyTitle>
        <EmptyDescription>
          新增服务商后，即可配置接口地址、模型和 API Key。
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button accessibilityLabel="新增翻译服务商" onPress={props.onAdd}>
          新增翻译服务商
        </Button>
      </EmptyContent>
    </Empty>
  );
}

function ProviderPickerEmptyState() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <KubaiIcon name="server" size={24} />
        </EmptyMedia>
        <EmptyTitle>选择或新增服务商</EmptyTitle>
        <EmptyDescription>
          在这里配置接口地址、模型和 API Key。
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
