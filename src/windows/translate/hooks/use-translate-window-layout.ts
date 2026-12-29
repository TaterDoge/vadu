import { cleanup, effect, type Point, signal, type ViewRef } from 'nsh';
import { currentWindow, displays } from 'nsh/desktop';

import { toolbarHeight } from '../components/TranslateTopBar';
import { atPointer } from '../position';
import { placeOnX11 } from '../x11';

export function useTranslateWindowLayout(
  position: Point | 'center' | undefined,
  settingsLoaded: () => boolean,
  managed: boolean,
) {
  const window = currentWindow();
  let openingPosition = position;
  const openingHeight = signal<number>();
  let workspaceRef: ViewRef | undefined;

  // sizeToContent 保留初始顶边；等首轮内容布局与原生外框同步后，只校正这一次。
  let shown = false;
  effect(() => {
    if (openingPosition === undefined) return;
    const state = window.state();
    if (shown && !state?.visible) {
      openingPosition = undefined;
      return;
    }
    shown ||= state?.visible === true;
    if (!settingsLoaded()) return;
    const height = openingHeight();
    if (
      !height ||
      !state?.visible ||
      state.mode !== 'normal' ||
      Math.abs(state.contentBounds.size.height - height) > 1
    )
      return;
    const position = openingPosition;
    openingPosition = undefined;
    if (position === 'center') window.center();
    else {
      const origin = atPointer(position, state.bounds.size, displays());
      window.setBounds({ origin });
      placeOnX11(window, false, origin);
    }
  });

  // 上限取所在屏幕可用高度，屏幕未知时不限制，交给窗口测量。
  function screenContentHeight() {
    const height = window.state()?.display?.visibleBounds.size.height;
    return height && height > toolbarHeight
      ? height - toolbarHeight
      : undefined;
  }

  let disposed = false;
  cleanup(() => {
    disposed = true;
  });
  cleanup(
    window.on('boundsChange', async () => {
      // 内容高度不变时，NSH 的 sizeToContent 不会校正手动拉伸后的窗口。
      const layout = managed ? await workspaceRef?.measure() : null;
      if (disposed) return;
      const state = window.state();
      if (!state || state.mode !== 'normal' || state.minimized) return;
      const { bounds, contentBounds, display } = state;
      const contentHeight = contentBounds.size.height;
      const extraHeight =
        contentHeight -
        (layout ? Math.ceil(layout.bounds.size.height) : contentHeight);
      // 保留布局与原生窗口之间不到一个点的舍入差异。
      const height =
        Math.abs(extraHeight) > 1
          ? bounds.size.height - extraHeight
          : undefined;
      const area = display?.visibleBounds;
      const y = area
        ? Math.max(
            area.origin.y,
            area.origin.y + area.size.height - (height ?? bounds.size.height),
          )
        : bounds.origin.y;
      if (height !== undefined || bounds.origin.y > y) {
        window.setBounds({
          size: height === undefined ? undefined : { height },
          origin: bounds.origin.y > y ? { y } : undefined,
        });
      }
    }),
  );

  return {
    screenContentHeight,
    maxWidth: () => window.state()?.contentBounds.size.width,
    setWorkspaceRef: (node: ViewRef) => {
      workspaceRef = node;
    },
    measureOpeningHeight: (height: number) => {
      if (openingPosition !== undefined) openingHeight.set(height);
    },
  };
}
