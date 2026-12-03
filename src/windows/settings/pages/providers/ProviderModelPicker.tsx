import { Activity, Layers, Minus, Plus, RefreshCw, Star } from 'lucide';
import { Text, View } from 'nsh';

import {
  Button,
  buttonGlyph,
  IconButton,
  iconButtonGlyph,
} from '@/components/ui/button';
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
import { Icon } from '@/lib/ui/icons';

import type { ProviderProfile } from '../../../../feature/settings/providers/config';
import { ModelCheckDialog } from './ModelCheckDialog';
import { hintClass, providerHeadingClass } from './providerStyles';
import type { ProviderModels } from './use-provider-models';

type ModelDraft = Pick<ProviderProfile, 'model'>;

export function ProviderModelPicker(props: {
  draft: () => ModelDraft;
  busy: boolean;
  models: ProviderModels;
  onChange: (model: string[]) => void;
}) {
  const model = props.models;
  return (
    <View class="gap-1.5">
      <View class="flex-row items-center justify-between gap-2">
        <Text class={`${providerHeadingClass} shrink-0`}>模型</Text>
        <View class="min-w-0 flex-row flex-wrap justify-end gap-1.5">
          <Button
            testID="provider-health-check"
            accessibilityLabel="测试模型"
            variant="secondary"
            icon={Activity}
            disabled={props.busy || !model.canCheckModels()}
            onPress={model.openModelCheck}
          >
            测试
          </Button>
          <Button
            testID="provider-model-list"
            accessibilityLabel="选择模型"
            variant="secondary"
            disabled={props.busy}
            onPress={() => model.changeModelPicker(true)}
          >
            <Icon icon={Layers} {...buttonGlyph('secondary')} />
            选择模型
          </Button>
          <ModelPickerSheet
            open={model.modelPickerOpen()}
            busy={props.busy}
            models={model.availableModels()}
            selected={props.draft().model}
            manualModel={model.manualModel()}
            onOpenChange={model.changeModelPicker}
            onRefresh={() => model.fetchModels()}
            canFetchModels={model.canFetchModels()}
            canAddModel={model.canAddModel()}
            onCancel={() => model.changeModelPicker(false)}
            onManualModelChange={model.manualModel.set}
            onAdd={model.addModel}
            onSelect={(id) => {
              const selected = props.draft().model;
              props.onChange(
                selected.includes(id)
                  ? selected.filter((value) => value !== id)
                  : [...selected, id],
              );
            }}
          />
        </View>
      </View>
      <ModelCheckDialog
        open={model.modelCheckOpen()}
        models={model.availableModels()}
        selectedId={model.checkModelId()}
        status={model.checkStatus()}
        busy={props.busy}
        loadingModels={props.busy && !model.checking()}
        checking={model.checking()}
        onSelect={(value) => {
          model.checkSelection.set(value);
          model.checkStatus.set('');
        }}
        onClose={model.closeModelCheck}
        onTest={model.testModel}
      />
      <Card>
        <CardContent>
          <ItemGroup testID="provider-model" accessibilityLabel="已选模型">
            <Each of={props.draft().model}>
              {(item) => (
                <SelectedModel
                  id={item()}
                  isDefault={props.draft().model[0] === item()}
                  busy={props.busy}
                  onSetDefault={() => {
                    const id = item();
                    props.onChange([
                      id,
                      ...props.draft().model.filter((other) => other !== id),
                    ]);
                  }}
                  onRemove={() =>
                    props.onChange(
                      props.draft().model.filter((id) => id !== item()),
                    )
                  }
                />
              )}
            </Each>
            <If when={props.draft().model.length === 0}>
              <Text class={hintClass}>未选择模型</Text>
            </If>
          </ItemGroup>
        </CardContent>
      </Card>
    </View>
  );
}

function ModelPickerSheet(props: {
  open: boolean;
  busy: boolean;
  models: string[];
  selected: string[];
  manualModel: string;
  onOpenChange: (open: boolean) => void;
  onRefresh: () => void;
  canFetchModels: boolean;
  canAddModel: boolean;
  onCancel: () => void;
  onManualModelChange: (value: string) => void;
  onAdd: () => void;
  onSelect: (id: string) => void;
}) {
  return (
    <Sheet
      open={props.open}
      onOpenChange={({ open }) => props.onOpenChange(open)}
    >
      <SheetContent side="right" accessibilityLabel="管理模型">
        <SheetHeader>
          <SheetTitle>选择模型</SheetTitle>
          <SheetDescription>点击模型切换启用状态</SheetDescription>
        </SheetHeader>
        <Command
          class="min-h-0 flex-1"
          accessibilityLabel="模型列表"
          searchAccessibilityLabel="搜索模型"
          placeholder="搜索模型…"
          autoFocus
          loading={props.busy}
          items={props.models.map((id) => ({
            id,
            label: id,
            checked: props.selected.includes(id),
            disabled: props.busy,
          }))}
          listStyle={{ flex: 1, minHeight: 0 }}
          searchSuffix={
            <IconButton
              accessibilityLabel="刷新模型列表"
              disabled={props.busy || !props.canFetchModels}
              onPress={props.onRefresh}
            >
              <Icon icon={RefreshCw} {...iconButtonGlyph()} />
            </IconButton>
          }
          empty={
            <Text class="px-3 py-2 text-sm text-muted-foreground">
              {props.models.length ? '没有匹配的模型' : '暂无模型'}
            </Text>
          }
          footer={
            <If when={props.busy && props.models.length === 0}>
              <Text class="px-3 py-2 text-sm text-muted-foreground">
                正在获取模型…
              </Text>
            </If>
          }
          onCancel={props.onCancel}
          onSelect={({ id }) => props.onSelect(id)}
        />
        <View class="flex-row items-center gap-2">
          <Input
            class="min-w-0 flex-1"
            accessibilityLabel="手动输入模型 ID"
            placeholder="输入模型 ID"
            maxLength={300}
            readonly={props.busy}
            value={props.manualModel}
            onChange={({ value }) => props.onManualModelChange(value)}
            onSubmit={props.onAdd}
          />
          <IconButton
            accessibilityLabel="添加模型"
            variant="secondary"
            size="lg"
            icon={Plus}
            disabled={!props.canAddModel}
            onPress={props.onAdd}
          />
        </View>
        <SheetFooter>
          <Button
            accessibilityLabel="完成选择"
            onPress={() => props.onOpenChange(false)}
          >
            {`完成(已选${props.selected.length}个)`}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function SelectedModel(props: {
  id: string;
  isDefault: boolean;
  busy: boolean;
  onSetDefault: () => void;
  onRemove: () => void;
}) {
  return (
    <Item size="sm" variant="outline">
      <ItemContent>
        <ItemTitle>{props.id}</ItemTitle>
      </ItemContent>
      <ItemActions>
        <IconButton
          icon={Star}
          size="sm"
          selected={props.isDefault}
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
        <IconButton
          icon={Minus}
          size="sm"
          accessibilityLabel={`移除模型 ${props.id}`}
          disabled={props.busy}
          onPress={props.onRemove}
        />
      </ItemActions>
    </Item>
  );
}
