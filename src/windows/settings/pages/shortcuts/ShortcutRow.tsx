import { RotateCcw } from 'lucide';
import { keymap, type Signal, Text, View, type ViewRef } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  buttonLook,
  IconButton,
  iconButtonGlyph,
} from '@/components/ui/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { Switch } from '@/components/ui/switch';
import { Icon } from '@/lib/ui/icons';
import {
  colors,
  controlHeight,
  feedback,
  rounded,
  shape,
} from '@/lib/ui/theme';

import {
  isGlobalShortcut,
  type ShortcutBinding,
} from '../../../../feature/settings';
import { shortcutStatus } from '../../../../feature/settings/shortcuts/runtime';
import type { shortcutGroups } from './constants';

export function ShortcutRow(props: {
  shortcut: () => (typeof shortcutGroups)[number]['items'][number];
  recording: Signal<string | null>;
  binding: () => ShortcutBinding | undefined;
  ready: boolean;
  busy: boolean;
  onToggleRecording: (id: string, field: ViewRef | undefined) => void;
  onBlur: (id: string) => void;
  onHover: () => void;
  onReset: (id: string) => void;
  onToggleEnabled: (id: string, enabled: boolean) => void;
}) {
  const { shortcut, recording } = props;
  const id = () => shortcut().id;
  const isRecording = () => recording() === id();
  const isGlobal = () => isGlobalShortcut(id());
  const fixedKeys = () => shortcut().fixedKeys;
  const status = () => (isGlobal() ? shortcutStatus()[id()] : undefined);
  const showPrompt = () => isRecording() || props.binding()?.keystroke === null;
  const label = () => {
    if (isRecording()) return '请按下快捷键';
    const fixed = fixedKeys();
    if (fixed) return '依次按 ' + fixed.join('、');
    const binding = props.binding();
    if (!binding) return '不可用';
    return binding.keystroke === null
      ? '点击录入'
      : keymap.label(binding.keystroke);
  };
  const keys = () => fixedKeys() ?? label().match(/[⌃⌥⇧⌘]|[^⌃⌥⇧⌘+]+/g) ?? [];
  let field: ViewRef | undefined;
  const recordingButton = buttonLook('ghost', { size: 'lg' });

  return (
    <>
      <Item
        testID={'shortcut-' + id()}
        variant="outline"
        style={{ flexWrap: 'wrap' }}
      >
        <ItemMedia variant="icon">
          <Icon icon={shortcut().icon} size={18} tint={colors.foreground} />
        </ItemMedia>
        <ItemContent style={{ flexBasis: 128 }}>
          <ItemTitle style={{ fontSize: 14 }}>{shortcut().title}</ItemTitle>
          <ItemDescription>{shortcut().description}</ItemDescription>
          <If when={status()}>
            <Text
              testID={'shortcut-' + id() + '-status'}
              accessibilityLiveRegion="polite"
              class="text-xs text-muted-foreground"
            >
              {status()}
            </Text>
          </If>
        </ItemContent>
        <ItemActions style={{ flexWrap: 'wrap' }}>
          {/* 原生 View 提供录入所需的失焦事件；外观取自 ghost 按钮，按键与提示共用一块背景。 */}
          <View
            role="button"
            focusable
            accessible
            ref={(node) => {
              field = node;
            }}
            testID={'shortcut-' + id() + '-input'}
            disabled={!isGlobal() || !props.ready}
            accessibilityLabel={
              shortcut().title +
              '快捷键 ' +
              (isRecording() ? '正在录入，再次点击或按 Esc 取消' : label())
            }
            accessibilityState={{ selected: isRecording() }}
            style={[
              recordingButton.style,
              {
                minHeight: controlHeight.lg,
                paddingHorizontal: 8,
                ...rounded(shape.container),
              },
              showPrompt() ? feedback.hoverStyle() : null,
            ]}
            hoverStyle={feedback.hoverStyle()}
            activeStyle={feedback.press('ghost').activeStyle}
            focusVisibleStyle={feedback.focusRing()}
            disabledStyle={recordingButton.disabledStyle}
            onMouseEnter={props.onHover}
            onFocus={props.onHover}
            onPress={() => props.onToggleRecording(id(), field)}
            onBlur={() => props.onBlur(id())}
          >
            <If
              when={showPrompt()}
              else={
                <KbdGroup>
                  <Each of={keys()}>
                    {(key) => (
                      <Kbd
                        class={
                          fixedKeys() ? 'h-6 min-h-6 min-w-6' : 'size-6 min-h-6'
                        }
                      >
                        {key()}
                      </Kbd>
                    )}
                  </Each>
                </KbdGroup>
              }
            >
              <Text class="text-xs font-medium text-muted-foreground">
                {label()}
              </Text>
            </If>
          </View>
          <If when={isGlobal()}>
            <IconButton
              disabled={!props.ready || props.busy}
              onPress={() => props.onReset(id())}
              accessibilityLabel={'重置' + shortcut().title + '快捷键'}
            >
              <Icon icon={RotateCcw} {...iconButtonGlyph()} />
            </IconButton>
          </If>
          <Switch
            testID={'shortcut-' + id() + '-enabled'}
            accessibilityLabel={'启用' + shortcut().title + '快捷键'}
            checked={
              fixedKeys() !== undefined || (props.binding()?.enabled ?? false)
            }
            disabled={!isGlobal() || !props.ready || props.busy}
            onCheckedChange={(checked) => props.onToggleEnabled(id(), checked)}
            size="sm"
          />
        </ItemActions>
      </Item>
      <If when={isRecording()}>
        <Alert testID={'shortcut-' + id() + '-tips'}>
          <AlertDescription>
            {
              '需要包含 ⌘ / Ctrl / Alt 等修饰键，主键可用字母、数字、方向键或标点键等；F1–F24 也可单独使用。'
            }
          </AlertDescription>
        </Alert>
      </If>
    </>
  );
}
