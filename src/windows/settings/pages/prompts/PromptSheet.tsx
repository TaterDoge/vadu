import { type JSX, Scroll, windowSize } from 'nsh';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

const horizontalPadding = 20;

export function PromptSheet(props: {
  title: string;
  description?: string;
  wide?: boolean;
  busy: boolean;
  onClose: () => void;
  children: JSX.Element;
  actions: JSX.Element;
}) {
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !props.busy) props.onClose();
      }}
    >
      <SheetContent
        side="right"
        scroll={false}
        // 窄窗口露出左上角的原生窗控按钮。
        style={{
          width: Math.min(props.wide ? 840 : 440, windowSize().width - 72),
          paddingHorizontal: 0,
        }}
        accessibilityLabel={props.title}
        closeOnEscape={!props.busy}
        closeOnBackdropPress={!props.busy}
      >
        <SheetHeader
          testID="prompt-sheet-header"
          class="shrink-0 border-b border-line pb-3"
          style={{ marginHorizontal: horizontalPadding }}
        >
          <SheetTitle>{props.title}</SheetTitle>
          <If when={props.description}>
            <SheetDescription>{props.description}</SheetDescription>
          </If>
        </SheetHeader>
        <Scroll
          testID="prompt-sheet-scroll"
          class="min-h-0 flex-1"
          // 内距放在滚动内容中，为输入框的焦点环留出绘制空间。
          contentStyle={{ gap: 16, paddingHorizontal: horizontalPadding }}
          keyboardDismissMode="on-drag"
        >
          {props.children}
        </Scroll>
        <SheetFooter
          class="border-t border-line pt-3"
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'flex-end',
            marginHorizontal: horizontalPadding,
          }}
        >
          {props.actions}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
