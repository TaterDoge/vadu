import { signal, View } from 'nsh';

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

const popupMaxHeight = 280;
const popupGap = 4;

type LanguagePickerProps = {
  items: { value: string; title: string }[];
  value: string;
  onChange: (value: string) => void;
  /** 受控开合；省略时组件自己维护。 */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled: boolean;
  accessibilityLabel: string;
  testID: string;
};

export function LanguagePicker(props: LanguagePickerProps) {
  const width = signal<number>();
  const availableHeight = signal<number>();
  const uncontrolledOpen = signal(false);
  let command: CommandRef | undefined;
  const open = () => props.open ?? uncontrolledOpen();

  function changeOpen(next: boolean) {
    if (props.open === undefined) uncontrolledOpen.set(next);
    props.onOpenChange?.(next);
  }

  return (
    <View
      class="min-w-0 flex-1"
      onLayout={({ bounds }) => width.set(bounds.size.width)}
    >
      <Popover
        open={open() && !props.disabled}
        onOpenChange={(open) => changeOpen(open)}
        onOpen={() => {
          command?.highlight(props.value);
          command?.focus();
        }}
        onClose={() => availableHeight.set(undefined)}
      >
        <PopoverTrigger disabled={props.disabled}>
          <Picker
            title={
              props.items.find((item) => item.value === props.value)?.title ??
              props.value
            }
            open={open() && !props.disabled}
            disabled={props.disabled}
            accessibilityLabel={props.accessibilityLabel}
            testID={props.testID}
            style={{ minWidth: 0 }}
          />
        </PopoverTrigger>
        <PopoverContent
          testID={`${props.testID}-popover`}
          side="bottom"
          align="start"
          sideOffset={popupGap}
          collisionPadding={popupGap}
          width={width()}
          onPosition={({ available }) => availableHeight.set(available.height)}
          // 用原生弹层报告的空间限制列表，避免盖住触发按钮。
          popupStyle={{
            maxHeight: Math.min(
              popupMaxHeight,
              availableHeight() ?? popupMaxHeight,
            ),
          }}
          style={{ padding: 0, flexShrink: 1, minHeight: 0 }}
        >
          {/* 立即卸载列表，避免它在弹层关闭后继续接管回车。 */}
          <If when={open() && !props.disabled}>
            <Command
              ref={(node) => {
                command = node;
              }}
              class="border-0 bg-transparent"
              accessibilityLabel={`${props.accessibilityLabel}列表`}
              searchAccessibilityLabel="搜索语言"
              placeholder="搜索语言"
              items={props.items.map(({ value, title }) => ({
                id: value,
                label: title,
                checked: value === props.value,
              }))}
              style={{ flexShrink: 1, minHeight: 0 }}
              searchStyle={{ height: 36 }}
              empty={<CommandEmpty label="没有匹配的语言" />}
              onCancel={() => changeOpen(false)}
              onSelect={(id) => {
                changeOpen(false);
                props.onChange(id);
              }}
            />
          </If>
        </PopoverContent>
      </Popover>
    </View>
  );
}
