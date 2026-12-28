import { cleanup, Overlay, signal, type ViewStyle } from 'nsh';
import { type ToastEntry, ToastManager, ToastStack } from 'nsh/base';

import { Spinner } from '@/components/ui/spinner';
import { Toast, ToastIcon, ToastTitle } from '@/components/ui/toast';
import { hasModalRoot, registerLayer } from '@/lib/ui/layer';
import { motionClass } from '@/lib/ui/motion';
import { titleBarInset } from '@/lib/ui/surface-look';
import { colors, motion } from '@/lib/ui/theme';

type Message = { type: 'loading' | 'success' | 'error'; title: string };

// 操作结果替换加载提示，登录信息保存失败则独立显示。
export function useBackupFeedback(style: () => ViewStyle) {
  const manager = new ToastManager();
  const entries = signal<ToastEntry[]>([]);
  let expanded = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  function sync() {
    entries.set(manager.entries());
    if (manager.isEmpty()) {
      clearInterval(timer);
      timer = undefined;
    } else {
      timer ??= setInterval(() => {
        if (manager.advance(expanded).changed) sync();
      }, 50);
    }
  }
  cleanup(() => {
    clearInterval(timer);
    manager.dispose();
  });
  function show(type: Message['type'], title: string, id = 'backup-toast') {
    const timeout =
      type === 'loading' ? null : type === 'success' ? 3000 : 5000;
    manager.push(id, { type, title }, { timeout });
    sync();
  }
  function dismiss(id = 'backup-toast') {
    if (manager.dismiss(id)) sync();
  }
  const newest = () => entries().findLast((entry) => entry.status !== 'ending');
  const draw = () => (
    <Overlay
      style={{
        pointerEvents: 'box-none',
        top: 0,
        left: 0,
        right: 0,
        alignItems: 'center',
        padding: 16,
        paddingTop: `calc(env(safe-area-inset-top) + ${16 + titleBarInset('top')}px)`,
      }}
    >
      <ToastStack
        placement="topCenter"
        style={[{ width: 340 }, style()]}
        onExpandedChange={(event) => {
          expanded = event.expanded;
        }}
        closeOnEscape={!!newest()}
        onCancel={() => {
          const entry = newest();
          if (entry) dismiss(entry.id);
        }}
      >
        <Each of={entries()} key={(entry) => entry.id}>
          {(entry) => {
            const message = () => entry().value as Message;
            return (
              <Toast
                type={message().type}
                testID={entry().id}
                accessibilityLabel={message().title}
                transitionStatus={entry().status}
                class={motionClass(['opacity', 'transform'], motion.fast)}
                startingClass="opacity-0 translate-y-2"
                endingClass="opacity-0 scale-95"
                swipingClass="transition-none"
                swipeDirection="up"
                onDismissRequest={() => dismiss(entry().id)}
                style={{ gridTemplateRows: 'auto' }}
              >
                <If when={message().type === 'loading'} else={<ToastIcon />}>
                  <Spinner
                    testID={`${entry().id}-spinner`}
                    diameter={18}
                    tint={colors.primary}
                    style={{ gridColumnStart: 1, gridRowStart: 1 }}
                  />
                </If>
                <ToastTitle>{message().title}</ToastTitle>
              </Toast>
            );
          }}
        </Each>
      </ToastStack>
    </Overlay>
  );
  cleanup(registerLayer('toast', draw));
  function Feedback() {
    return <If when={!hasModalRoot()}>{draw()}</If>;
  }
  return { show, dismiss, Feedback };
}
