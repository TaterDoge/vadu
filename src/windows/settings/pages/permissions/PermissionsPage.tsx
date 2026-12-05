import { Text, View } from 'nsh';

import { supportedPermissions } from './permission-definitions';
import { PermissionPanel } from './PermissionPanel';

export function PermissionsPage() {
  return (
    <View testID="settings-permissions-page" class="gap-4">
      <Text class="text-sm leading-5 text-muted-foreground">
        系统权限集中在这里管理；各项权限独立授权，按需开启。
      </Text>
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
