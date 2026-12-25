import { appInfo, Text, View } from 'nsh';

import { Button } from '@/components/ui/button';

import { KubaiIcon } from '../../../../components/KubaiIcon';
import { supportedPermissions } from './permission-definitions';
import { PermissionPanel } from './PermissionPanel';

export function PermissionsPage(props: { onPreviewOnboarding: () => void }) {
  const arrow = KubaiIcon.interaction();
  return (
    <View testID="settings-permissions-page" class="gap-4">
      <View class="flex-row flex-wrap items-center">
        <Text class="text-sm leading-5 text-muted-foreground">
          系统权限集中在这里管理；各项权限独立授权，按需开启。
        </Text>
        <If when={appInfo().development}>
          <Button
            {...arrow.events}
            testID="preview-onboarding"
            accessibilityLabel="重新打开新手引导"
            size="sm"
            variant="ghost"
            class="px-1"
            onPress={props.onPreviewOnboarding}
          >
            <View class="flex-row items-center gap-1">
              <Text class="text-xs text-foreground">重新打开新手引导</Text>
              <KubaiIcon name="arrow-right" size={14} interaction={arrow} />
            </View>
          </Button>
        </If>
      </View>
      {supportedPermissions.map((permission) => (
        <PermissionPanel permission={permission} />
      ))}
      <If when={supportedPermissions.length === 0}>
        <Text class="text-sm text-muted-foreground">
          当前平台没有需要单独配置的系统权限。
        </Text>
      </If>
    </View>
  );
}
