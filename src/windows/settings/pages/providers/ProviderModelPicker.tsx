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
import { Toggle } from '@/components/ui/toggle';
import { Icon } from '@/lib/ui/icons';

import { ModelCheckDialog } from './ModelCheckDialog';
import { hintClass, providerHeadingClass } from './provider-styles';
import { useProviderModelStore } from './use-provider-models';

export function ProviderModelPicker() {
  const model = useProviderModelStore();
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
            disabled={model.busy() || !model.canCheckModels()}
            onPress={model.openModelCheck}
          >
            测试
          </Button>
          <Button
            testID="provider-model-list"
            accessibilityLabel="选择模型"
            variant="secondary"
            disabled={model.busy()}
            onPress={() => model.changeModelPicker(true)}
          >
            <Icon icon={Layers} {...buttonGlyph('secondary')} />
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
                  isDefault={model.selectedModels()[0] === item()}
                  busy={model.busy()}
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
          <SheetDescription>点击模型切换启用状态</SheetDescription>
        </SheetHeader>
        <Command
          class="min-h-0 flex-1"
          accessibilityLabel="模型列表"
          searchAccessibilityLabel="搜索模型"
          placeholder="搜索模型…"
          autoFocus
          loading={model.busy()}
          items={model.availableModels().map((id) => ({
            id,
            label: id,
            checked: model.isSelected(id),
            disabled: model.busy(),
          }))}
          listStyle={{ flex: 1, minHeight: 0 }}
          searchSuffix={
            <IconButton
              accessibilityLabel="刷新模型列表"
              disabled={model.busy() || !model.canFetchModels()}
              onPress={() => model.fetchModels()}
            >
              <Icon icon={RefreshCw} {...iconButtonGlyph()} />
            </IconButton>
          }
          empty={
            <Text class="px-3 py-2 text-sm text-muted-foreground">
              {model.availableModels().length ? '没有匹配的模型' : '暂无模型'}
            </Text>
          }
          footer={
            <If when={model.busy() && model.availableModels().length === 0}>
              <Text class="px-3 py-2 text-sm text-muted-foreground">
                正在获取模型…
              </Text>
            </If>
          }
          onCancel={close}
          onSelect={(id) => model.toggleModel(id)}
        />
        <View class="flex-row items-center gap-2">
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
          <IconButton
            accessibilityLabel="添加模型"
            variant="secondary"
            size="lg"
            icon={Plus}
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
        <Toggle
          icon={Star}
          iconFill
          size="sm"
          pressed={props.isDefault}
          accessibilityLabel={
            props.isDefault
              ? `默认模型 ${props.id}`
              : `将 ${props.id} 设为默认模型`
          }
          disabled={props.busy}
          onPressedChange={(pressed) => {
            if (pressed) props.onSetDefault();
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
