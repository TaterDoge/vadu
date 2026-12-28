import {
  cleanup,
  effect,
  type JSX,
  linkedSignal,
  reduceMotion,
  signal,
  untracked,
  View,
} from 'nsh';

import {
  DisclosureChevron,
  disclosurePanel,
  disclosureTriggerLook,
} from '@/lib/ui/disclosure';
import { colors, isDark, motion } from '@/lib/ui/theme';

import type { TranslationSession } from '../../../app/translation-session';
import { useTranslationWorkspace } from '../translation-workspace';
import { TranslationResultHeader } from './TranslationResultHeader';

export function TranslationResultPanel(props: {
  session: TranslationSession;
  children: JSX.Element;
}) {
  const { open, profile, input } = props.session;
  const { speech } = useTranslationWorkspace();
  const look = disclosureTriggerLook({ first: true, open });
  const contentHeight = signal(0);
  const duration = () => (reduceMotion() ? 0 : motion.fast.duration);

  // 新请求和清空直接采用会话状态，避免影响流式译文的贴底滚动。
  const progress = linkedSignal(() => {
    input();
    return Number(duration() ? untracked(open) : open());
  });

  // sizeToContent 读取布局高度。逐帧改变裁切区域，让窗口与卡片一起收放。
  effect(() => {
    input();
    const target = Number(open());
    const from = untracked(progress);
    const remaining = duration() * Math.abs(target - from);
    if (!remaining) return;

    let start: number | undefined;
    function tick(time: number) {
      start ??= time;
      const t = Math.min(1, (time - start) / remaining);
      progress.set(target + (from - target) * (1 - t) ** 2);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    let frame = requestAnimationFrame(tick);
    cleanup(() => cancelAnimationFrame(frame));
  });

  return (
    <View class="p-1">
      <View
        {...look.row}
        accessible
        role="button"
        accessibilityLabel={profile().name + '翻译内容'}
        accessibilityState={{ expanded: open() }}
        class={`${look.class} bg-foreground/4 enabled:hover:bg-foreground/8`}
        style={[
          look.style,
          { marginHorizontal: 0, paddingTop: 4, paddingBottom: 4, gap: 0 },
        ]}
        onPress={() => {
          open.update((value) => !value);
          if (!open()) speech.stop(profile().id);
        }}
      >
        <View class="min-w-0 flex-1">
          <TranslationResultHeader session={props.session} />
        </View>
        <DisclosureChevron accordion />
      </View>
      <If when={open() || progress() > 0}>
        <View
          class="overflow-hidden"
          accessibilityElementsHidden={!open()}
          style={{
            height: progress() === 1 ? undefined : contentHeight() * progress(),
            pointerEvents: open() ? 'auto' : 'none',
          }}
        >
          {/* 内层始终按自然高度排版，收起时只裁切，不压缩正文和工具栏。 */}
          <View
            style={{ ...disclosurePanel(), flexShrink: 0 }}
            onLayout={({ bounds }) => contentHeight.set(bounds.size.height)}
          >
            {props.children}
          </View>
        </View>
      </If>
    </View>
  );
}
