import { Text, View } from 'nsh';

import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

/** 侧栏底部只显示进行中或等待重试的任务，不挤占分类滚动区。 */
export function SidebarTask(props: {
  label: string;
  progress: () => number | null;
  failed: () => boolean;
  retry: () => void;
}) {
  return (
    <If when={props.failed() || props.progress() !== null}>
      <View testID="sidebar-task" class="min-w-0 flex-1 gap-1">
        <If
          when={props.failed()}
          else={
            <View class="gap-1">
              <View class="flex-row items-center justify-between">
                <Text class="text-xs text-muted-foreground">
                  {props.label}下载
                </Text>
                <Text class="text-xs text-muted-foreground">{`${props.progress() ?? 0}%`}</Text>
              </View>
              <Progress
                accessibilityLabel={`${props.label}下载`}
                height={4}
                value={props.progress() ?? 0}
              />
            </View>
          }
        >
          <Button
            size="sm"
            variant="outline"
            accessibilityLabel={`重试下载${props.label}`}
            onPress={props.retry}
          >
            重试下载{props.label}
          </Button>
        </If>
      </View>
    </If>
  );
}
