import { ChevronDown } from 'lucide';
import { cleanup, linkedSignal, signal, Text, View } from 'nsh';

import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  type CommandRef,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Picker } from '@/components/ui/select';
import { Icon } from '@/lib/ui/icons';
import { alpha, colors } from '@/lib/ui/theme';

import { KubaiIcon } from './KubaiIcon';

const popupMaxHeight = 280;
const popupGap = 4;

type LanguagePickerProps = {
  items: { value: string; title: string }[];
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  accessibilityLabel: string;
  testID: string;
  variant?: 'field' | 'toolbar';
};

export function LanguagePicker(props: LanguagePickerProps) {
  const width = signal<number>();
  const availableHeight = signal<number>();
  const query = signal('');
  const toolbar = () => props.variant === 'toolbar';
  const mode = linkedSignal<'hover' | 'search' | null>(() => {
    // 开始翻译时关闭列表，结束后不自动重新展开。
    void props.disabled;
    return null;
  });
  const open = () => mode() !== null && !props.disabled;
  const title = () =>
    props.items.find((item) => item.value === props.value)?.title ??
    props.value;
  let command: CommandRef | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let focusFrame: number | undefined;
  const stopTimer = () => clearTimeout(timer);
  cleanup(() => {
    stopTimer();
    if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
  });

  // macOS 会把弹层移入单独的原生面板，下一帧再聚焦才能接收键盘输入。
  function focusSearch() {
    if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
    focusFrame = requestAnimationFrame(() => {
      focusFrame = undefined;
      if (mode() === 'search') command?.focus();
    });
  }

  function activateList() {
    command?.highlight(props.value);
    if (mode() === 'search') focusSearch();
  }

  function show(next: 'hover' | 'search') {
    query.set('');
    mode.set(next);
    // 退场途中重新打开会复用列表，不会再次触发 onOpen。
    if (command) activateList();
  }

  function close() {
    stopTimer();
    mode.set(null);
  }

  function enter() {
    stopTimer();
    if (!toolbar() || open() || props.disabled) return;
    timer = setTimeout(() => {
      if (!props.disabled && !open()) show('hover');
    }, 200);
  }

  function leave() {
    stopTimer();
    // 给指针留出从按钮跨过间隙移入弹层的时间。
    if (mode() === 'hover') timer = setTimeout(close, 250);
  }

  return (
    <View
      class={toolbar() ? 'min-w-0 shrink' : 'min-w-0 flex-1'}
      onLayout={({ bounds }) => width.set(bounds.size.width)}
      onMouseEnter={enter}
      onMouseLeave={leave}
    >
      <Popover
        open={open()}
        onOpenChange={(next, { reason }) => {
          stopTimer();
          // 悬停时保留原文焦点，随后点击按钮才进入搜索。
          if (reason === 'triggerPress' && mode() === 'hover') {
            mode.set('search');
            focusSearch();
          } else if (next) show('search');
          else close();
        }}
        onOpen={activateList}
        onClose={() => {
          command = undefined;
          availableHeight.set(undefined);
        }}
      >
        <PopoverTrigger disabled={props.disabled}>
          <If
            when={toolbar()}
            else={
              <Picker
                title={title()}
                open={open()}
                disabled={props.disabled}
                accessibilityLabel={props.accessibilityLabel}
                testID={props.testID}
                style={{ minWidth: 0 }}
              />
            }
          >
            <Button
              variant="ghost"
              size="sm"
              expanded={open()}
              accessibilityValue={{ text: title() }}
              disabled={props.disabled}
              accessibilityLabel={props.accessibilityLabel}
              testID={props.testID}
              style={{ minWidth: 0, height: 24, paddingHorizontal: 4, gap: 4 }}
              hoverStyle={{ backgroundColor: alpha(colors.foreground, 0.05) }}
            >
              <Text
                class="min-w-0 shrink text-xs font-medium"
                style={{
                  color: colors.primary,
                  numberOfLines: 1,
                  textOverflow: 'ellipsis',
                }}
              >
                {title()}
              </Text>
              <Icon icon={ChevronDown} size={12} tint={colors.primaryInk} />
            </Button>
          </If>
        </PopoverTrigger>
        <PopoverContent
          testID={`${props.testID}-popover`}
          side="bottom"
          align="start"
          sideOffset={popupGap}
          collisionPadding={popupGap}
          width={toolbar() ? 232 : width()}
          onPosition={({ available }) => availableHeight.set(available.height)}
          // 用原生弹层报告的空间限制列表，避免盖住触发按钮。
          popupClass={`max-h-[${Math.min(popupMaxHeight, availableHeight() ?? popupMaxHeight)}px]`}
          style={{ padding: 0, flexShrink: 1, minHeight: 0 }}
        >
          {/* 由 Popover 在退场结束后卸载列表，避免面板先塌成一条线。 */}
          <Command
            ref={(node) => {
              command = node;
            }}
            class="border-0 bg-transparent"
            accessibilityLabel={`${props.accessibilityLabel}列表`}
            searchPrefix={
              <KubaiIcon
                name="search"
                size={16}
                primary={colors.mutedForeground}
              />
            }
            searchAccessibilityLabel="搜索语言"
            placeholder="搜索语言"
            items={props.items.map(({ value, title }) => ({
              id: value,
              label: title,
              checked: value === props.value,
            }))}
            query={query()}
            onQueryChange={(event) => query.set(event.query)}
            onMouseEnter={stopTimer}
            onMouseLeave={leave}
            onFocusIn={() => {
              stopTimer();
              if (mode() === 'hover') {
                mode.set('search');
                focusSearch();
              }
            }}
            style={{ flexShrink: 1, minHeight: 0 }}
            searchStyle={{ height: 36 }}
            empty={<CommandEmpty label="没有匹配的语言" />}
            onCancel={close}
            onSelect={(id) => {
              close();
              props.onChange(id);
            }}
          />
        </PopoverContent>
      </Popover>
    </View>
  );
}
