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

import { hintClass, providerHeadingClass } from './providerStyles';

export function ModelCheckDialog(props: {
  open: boolean;
  models: string[];
  selectedId: string | null;
  status: string;
  busy: boolean;
  loadingModels: boolean;
  checking: boolean;
  onSelect: (value: string | null) => void;
  onClose: () => void;
  onTest: () => void;
}) {
  return (
    <Dialog
      open={props.open}
      onOpenChange={({ open }) => {
        if (!open) props.onClose();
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
              onPress={props.onClose}
            />
          </View>
          <View class="gap-2">
            <Text class={providerHeadingClass}>选择模型</Text>
            <Select
              value={props.selectedId}
              placeholder="暂无可检测的模型"
              disabled={props.busy || props.models.length === 0}
              onChange={({ value }) => props.onSelect(value)}
            >
              <SelectTrigger
                testID="provider-health-model"
                accessibilityLabel="选择要检测的模型"
                style={{ width: '100%' }}
              />
              <SelectContent
                items={props.models.map((id) => ({ value: id, title: id }))}
                cover={false}
              />
            </Select>
          </View>
          <If when={props.status !== '' || props.loadingModels}>
            <Text class={hintClass} accessibilityLiveRegion="polite">
              {props.loadingModels ? '正在获取模型…' : props.status}
            </Text>
          </If>
        </View>
        <DialogFooter style={{ paddingTop: 20 }}>
          <Button
            accessibilityLabel="取消"
            variant="secondary"
            onPress={props.onClose}
          >
            取消
          </Button>
          <Button
            accessibilityLabel="开始"
            busy={props.checking}
            disabled={props.loadingModels || props.selectedId === null}
            onPress={props.onTest}
          >
            开始
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
