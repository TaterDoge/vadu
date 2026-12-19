import { effect, Image, Scroll, type ScrollRef, signal, Text, View } from 'nsh';
import { currentWindow } from 'nsh/desktop';

import appIcon from '@/assets/icon.png';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { colors } from '@/lib/ui/theme';

import { Settings, settingsErrorMessage } from '../../feature/settings';
import { holdSettingsFocus } from './open';
import { supportedPermissions } from './pages/permissions/permission-definitions';
import { PermissionPanel } from './pages/permissions/PermissionPanel';
import { ProviderWorkspace } from './pages/providers/ProviderWorkspace';
import { globalShortcutGroup } from './pages/shortcuts/constants';
import { ShortcutList } from './pages/shortcuts/ShortcutList';

type OnboardingStep = 'permissions' | 'shortcuts' | 'providers';

const steps: OnboardingStep[] = [
  ...(supportedPermissions.length > 0 ? ['permissions' as const] : []),
  'shortcuts',
  'providers',
];
const stepIndexes = steps.map((_, index) => index);
const toastId = 'onboarding-toast';

export function Onboarding(props: { preview: boolean; onExit: () => void }) {
  const step = signal(0);
  const saving = signal(false);
  let scroll: ScrollRef | undefined;
  const currentStep = () => steps[step()];
  const permissionStep = () => currentStep() === 'permissions';
  const providerStep = () => currentStep() === 'providers';
  const isLastStep = () => step() === steps.length - 1;
  const providerReady = () =>
    Boolean(
      Settings.current()?.profiles.some(
        (profile) =>
          profile.enabled &&
          profile.translationEnabled &&
          profile.model.length > 0,
      ),
    );

  effect(() => {
    if (providerStep()) return;
    step();
    scroll?.scrollTo({ y: 0 });
  });

  // 权限页会把焦点交给系统设置，期间暂停失焦隐藏，并暂时回到普通层级避免遮挡。
  const window = currentWindow();
  effect(() => {
    if (!permissionStep()) return;
    const releaseFocus = holdSettingsFocus();
    window.set({ level: 'normal' });
    return () => {
      window.set({ level: 'floating' });
      releaseFocus();
    };
  });

  async function exit() {
    if (saving()) return;
    if (!props.preview) {
      saving.set(true);
      try {
        await Settings.setGeneral({ onboardingPending: false });
      } catch (cause) {
        toast.error(
          settingsErrorMessage(
            cause,
            '无法保存引导状态，已进入设置；稍后可重新打开引导。',
          ),
          { id: toastId, testID: toastId, duration: 6000 },
        );
      } finally {
        saving.set(false);
      }
    }
    props.onExit();
  }

  const title = () => {
    switch (currentStep()) {
      case 'permissions':
        return '按需开启系统权限';
      case 'shortcuts':
        return '随时唤起 Vadu';
      case 'providers':
        return '配置翻译服务';
    }
  };
  const description = () => {
    switch (currentStep()) {
      case 'permissions':
        return '按需开启后即可使用划词和截图识别，稍后也可以在「设置 → 权限」中调整；只有点击「前往设置」时才会请求授权。';
      case 'shortcuts':
        return '在任意应用中唤起翻译浮窗，或直接框选屏幕文字。点击键帽录入组合键，修改会实时保存。';
      case 'providers':
        return providerReady()
          ? '已启用带模型的翻译服务商，可以开始使用。'
          : '填写服务商信息，选择或手动添加模型，点「新增服务商」保存；也可以先跳过。';
    }
  };

  return (
    <View
      testID="onboarding"
      role="region"
      accessibilityLabel="新手引导"
      class="min-h-0 flex-1 flex-col overflow-hidden bg-background"
    >
      <View
        desktop={{ windowDrag: true }}
        class="flex-row items-center justify-between gap-4 px-6 pt-5 pb-3"
      >
        <View class="flex-row items-center gap-3">
          <Image
            testID="onboarding-logo"
            src={appIcon}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ width: 32, height: 32 }}
          />
          <Text class="text-lg font-semibold text-foreground">Vadu</Text>
        </View>
        <Button
          testID="onboarding-skip"
          variant="ghost"
          size="sm"
          pending={saving()}
          onPress={exit}
        >
          跳过
        </Button>
      </View>

      <If
        when={providerStep()}
        else={
          <Scroll
            testID="onboarding-scroll"
            class="min-h-0 flex-1"
            contentClass="grow"
            ref={(node) => {
              scroll = node;
            }}
          >
            <View
              class="mx-auto w-full gap-6 px-6 pb-6"
              style={{ maxWidth: 720 }}
            >
              <OnboardingHeading
                step={step()}
                title={title()}
                description={description()}
              />
              <If
                when={permissionStep()}
                else={<ShortcutList groups={[globalShortcutGroup]} />}
              >
                <View class="gap-4">
                  <Each
                    of={supportedPermissions}
                    key={(permission) => permission.id}
                  >
                    {(permission) => (
                      <PermissionPanel permission={permission()} />
                    )}
                  </Each>
                </View>
              </If>
            </View>
          </Scroll>
        }
      >
        <View
          testID="onboarding-provider-step"
          class="min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden px-6 pb-4"
        >
          <OnboardingHeading
            step={step()}
            title={title()}
            description={description()}
            descriptionTestID={
              providerReady()
                ? 'onboarding-provider-ready'
                : 'onboarding-provider-required'
            }
          />
          {/* ProviderWorkspace 自带滚动，外层只提供有界高度，不能再套 Scroll。 */}
          <View class="min-h-0 min-w-0 flex-1">
            <ProviderWorkspace startWithEditor />
          </View>
        </View>
      </If>

      <View class="flex-row items-center justify-between gap-3 border-t border-border px-6 py-3">
        <View class="flex-row items-center">
          <If when={step() > 0}>
            <Button
              testID="onboarding-back"
              variant="ghost"
              size="sm"
              onPress={() => step.set(step() - 1)}
            >
              上一步
            </Button>
          </If>
        </View>
        <If
          when={isLastStep()}
          else={
            <Button
              testID="onboarding-next"
              size="sm"
              onPress={() => step.set(step() + 1)}
            >
              下一步
            </Button>
          }
        >
          <Button
            testID="onboarding-finish"
            size="sm"
            pending={saving()}
            disabled={!providerReady()}
            onPress={exit}
          >
            开始使用
          </Button>
        </If>
      </View>
    </View>
  );
}

function OnboardingHeading(props: {
  step: number;
  title: string;
  description: string;
  descriptionTestID?: string;
}) {
  return (
    <View class="gap-2">
      <View class="flex-row items-center gap-3">
        <Text class="text-xs font-medium text-muted-foreground">
          {`第 ${props.step + 1} / ${steps.length} 步`}
        </Text>
        <View
          class="flex-row items-center gap-1.5"
          accessibilityLabel={`第 ${props.step + 1} 步，共 ${steps.length} 步`}
        >
          <Each of={stepIndexes} key={(index) => index}>
            {(index) => (
              <View
                class="h-1 rounded-full"
                style={{
                  width: index() === props.step ? 24 : 8,
                  backgroundColor:
                    index() === props.step ? colors.primary : colors.border,
                }}
              />
            )}
          </Each>
        </View>
      </View>
      <Text
        role="header"
        accessibilityLevel={1}
        class="text-xl font-semibold text-foreground"
      >
        {props.title}
      </Text>
      <Text
        testID={props.descriptionTestID}
        class="text-sm leading-5 text-muted-foreground"
      >
        {props.description}
      </Text>
    </View>
  );
}
