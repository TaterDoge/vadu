import { Text, View } from 'nsh';

import { Button, buttonGlyph, iconButtonGlyph } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Command } from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemTitle,
} from '@/components/ui/item';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Status } from '@/components/ui/status';
import { colors } from '@/lib/ui/theme';

import { KubaiIcon } from '../../../../components/KubaiIcon';
import { ModelCheckDialog } from './ModelCheckDialog';
import { hintClass, providerHeadingClass } from './provider-styles';
import { useProviderModelStore } from './use-provider-models';

export function ProviderModelPicker() {
  const pickerIcon = KubaiIcon.interaction();
  const model = useProviderModelStore();
  return (
    <View class="gap-1.5">
      <View class="flex-row items-center justify-between gap-2">
        <Text class={`${providerHeadingClass} shrink-0`}>模型</Text>
        <View class="min-w-0 flex-row flex-wrap items-center justify-end gap-1.5">
          <KubaiIcon.RevealButton
            name="heart-pulse"
            size="md"
            controlVariant="secondary"
            testID="provider-health-check"
            accessibilityLabel="测试模型"
            label="测试"
            disabled={model.editorBusy() || !model.canCheckModels()}
            onPress={model.openModelCheck}
          />
          <Button
            {...pickerIcon.events}
            testID="provider-model-list"
            accessibilityLabel="选择模型"
            class="cursor-pointer"
            variant="secondary"
            disabled={model.editorBusy()}
            onPress={() => model.changeModelPicker(true)}
          >
            <KubaiIcon
              name="layers"
              size={buttonGlyph('secondary').size}
              disabled={model.editorBusy()}
              interaction={pickerIcon}
            />
            选择模型
          </Button>
          <ModelPickerSheet />
        </View>
      </View>
      <ModelCheckDialog />
      <Card>
        <CardContent>
          <ItemGroup testID="provider-model" accessibilityLabel="已选模型">
            <Each of={model.selectedModels()}>
              {(item) => (
                <SelectedModel
                  id={item()}
                  missing={model.missingModels().includes(item())}
                  isDefault={model.selectedModels()[0] === item()}
                  busy={model.editorBusy()}
                  onSetDefault={() => model.setDefaultModel(item())}
                  onRemove={() => model.removeModel(item())}
                />
              )}
            </Each>
            <If when={model.selectedModels().length === 0}>
              <Text class={hintClass}>未选择模型</Text>
            </If>
          </ItemGroup>
        </CardContent>
      </Card>
    </View>
  );
}

function ModelListStatus() {
  const model = useProviderModelStore();
  return (
    <View class="gap-1">
      <If when={!!model.listError()}>
        <Text
          class="text-sm text-destructive"
          accessibilityLiveRegion="polite"
        >{`无法核对已选模型。${model.listError()}`}</Text>
        <If when={model.canComparePublic()}>
          <Button
            variant="secondary"
            accessibilityLabel="核对本机公开列表"
            disabled={model.busy()}
            onPress={() => model.fetchModels({ publicLocal: true })}
          >
            核对本机公开列表
          </Button>
        </If>
      </If>
      <If when={model.publicList()}>
        <Text class={hintClass}>
          当前为本机公开列表，可能与密钥可用的模型不同。未验证 API Key。
        </Text>
      </If>
    </View>
  );
}

function ModelPickerSheet() {
  const model = useProviderModelStore();
  const close = () => model.changeModelPicker(false);
  return (
    <Sheet
      open={model.modelPickerOpen()}
      onOpenChange={(open) => model.changeModelPicker(open)}
    >
      <SheetContent side="right" scroll={false} accessibilityLabel="管理模型">
        <SheetHeader>
          <SheetTitle>选择模型</SheetTitle>
          <View class="flex-row items-center justify-between gap-1">
            <SheetDescription>点击模型切换启用状态</SheetDescription>
            <If when={model.missingModels().length > 0}>
              <Button
                size="sm"
                variant="destructive"
                accessibilityLabel="清理失效模型"
                disabled={model.busy()}
                onPress={model.clearMissingModels}
              >
                清理失效模型
              </Button>
            </If>
          </View>
        </SheetHeader>
        <Command
          class="min-h-0 flex-1"
          accessibilityLabel="模型列表"
          searchAccessibilityLabel="搜索模型"
          placeholder="搜索模型…"
          autoFocus
          loading={model.busy()}
          items={model.pickerModels().map((id) => ({
            id,
            label: id,
            checked: model.isSelected(id),
            disabled: model.busy(),
          }))}
          listStyle={{ flex: 1, minHeight: 0 }}
          searchPrefix={<KubaiIcon name="search" size={16} />}
          searchSuffix={
            <KubaiIcon.Button
              name="sync"
              iconSize={iconButtonGlyph().size}
              accessibilityLabel="刷新模型列表"
              disabled={model.busy() || !model.canFetchModels()}
              onPress={() => model.fetchModels()}
            />
          }
          empty={
            <Text class="px-3 py-2 text-sm text-muted-foreground">
              {model.pickerModels().length ? '没有匹配的模型' : '暂无模型'}
            </Text>
          }
          footer={
            <If when={model.busy() && model.pickerModels().length === 0}>
              <Text class="px-3 py-2 text-sm text-muted-foreground">
                正在获取模型…
              </Text>
            </If>
          }
          onCancel={close}
          onSelect={(id) => model.toggleModel(id)}
        />
        <If when={!!model.listError() || model.publicList()}>
          <ModelListStatus />
        </If>
        <View class="flex-row items-center gap-1">
          <Input
            class="min-w-0 flex-1"
            accessibilityLabel="手动输入模型 ID"
            placeholder="输入模型 ID"
            maxLength={300}
            readOnly={model.busy()}
            value={model.manualModel()}
            onValueChange={(value) => model.manualModel.set(value)}
            onSubmit={model.addModel}
          />
          <KubaiIcon.Button
            name="plus-square"
            accessibilityLabel="添加模型"
            size="lg"
            iconSize={28}
            disabled={!model.canAddModel()}
            onPress={model.addModel}
          />
        </View>
        <SheetFooter>
          <Button accessibilityLabel="完成选择" onPress={close}>
            {`完成(已选${model.selectedModels().length}个)`}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function SelectedModel(props: {
  id: string;
  missing: boolean;
  isDefault: boolean;
  busy: boolean;
  onSetDefault: () => void;
  onRemove: () => void;
}) {
  return (
    <Item size="sm" variant="outline">
      <ItemContent
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
      >
        <ItemTitle>{props.id}</ItemTitle>
        <If when={props.missing}>
          <Status
            tone="destructive"
            label="模型已失效"
            accessibilityLabel={`${props.id} 模型已失效`}
            class="shrink-0"
          />
        </If>
      </ItemContent>
      <ItemActions>
        <KubaiIcon.RevealButton
          name="star"
          accessibilityState={{ pressed: props.isDefault }}
          primary={props.isDefault ? undefined : colors.accentForeground}
          class={props.isDefault ? 'bg-accent' : undefined}
          label={props.isDefault ? '默认模型' : '设为默认'}
          accessibilityLabel={
            props.isDefault
              ? `默认模型 ${props.id}`
              : `将 ${props.id} 设为默认模型`
          }
          disabled={props.busy}
          onPress={() => {
            if (!props.isDefault) props.onSetDefault();
          }}
        />
        <KubaiIcon.RevealButton
          name="trash"
          label="移除"
          accessibilityLabel={`移除模型 ${props.id}`}
          disabled={props.busy}
          onPress={props.onRemove}
        />
      </ItemActions>
    </Item>
  );
}
