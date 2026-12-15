import { X } from 'lucide';
import { Text, View } from 'nsh';

import { Button, IconButton } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectTrigger } from '@/components/ui/select';

import { hintClass, providerHeadingClass } from './provider-styles';
import { useProviderModelStore } from './use-provider-models';

export function ModelCheckDialog() {
  const model = useProviderModelStore();
  const loadingModels = () => model.busy() && !model.checking();
  return (
    <Dialog
      open={model.modelCheckOpen()}
      onOpenChange={(open) => {
        if (!open) model.closeModelCheck();
      }}
    >
      <DialogContent
        testID="provider-health-dialog"
        accessibilityLabel="模型检测"
        width={400}
        scroll={false}
      >
        <View class="gap-3">
          <View class="flex-row items-center justify-between gap-2">
            <DialogTitle>模型检测</DialogTitle>
            <IconButton
              icon={X}
              size="sm"
              accessibilityLabel="关闭模型检测"
              onPress={model.closeModelCheck}
            />
          </View>
          <View class="gap-2">
            <Text class={providerHeadingClass}>选择模型</Text>
            <Select
              value={model.checkModelId()}
              placeholder="暂无可检测的模型"
              disabled={model.busy() || model.availableModels().length === 0}
              onValueChange={(value) => model.selectCheckModel(value)}
            >
              <SelectTrigger
                testID="provider-health-model"
                accessibilityLabel="选择要检测的模型"
                style={{ width: '100%' }}
              />
              <SelectContent
                items={model
                  .availableModels()
                  .map((id) => ({ value: id, title: id }))}
                cover={false}
              />
            </Select>
          </View>
          <If when={model.checkStatus() !== '' || loadingModels()}>
            <Text class={hintClass} accessibilityLiveRegion="polite">
              {loadingModels() ? '正在获取模型…' : model.checkStatus()}
            </Text>
          </If>
        </View>
        <DialogFooter style={{ paddingTop: 20 }}>
          <Button
            accessibilityLabel="取消"
            variant="secondary"
            onPress={model.closeModelCheck}
          >
            取消
          </Button>
          <Button
            accessibilityLabel="开始"
            pending={model.checking()}
            disabled={loadingModels() || model.checkModelId() === null}
            onPress={model.testModel}
          >
            开始
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
