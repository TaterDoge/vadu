import { effect, type ScrollRef, signal, untracked, type ViewRef } from 'nsh';

type ScrollEvent = {
  offset: { y: number };
  contentSize: { height: number };
  size: { height: number };
};

export function useTranslationScroll(
  pending: () => boolean,
  readResults: () => void,
  focusInput: () => void,
) {
  const atBottom = signal(true);
  const showBackToTop = signal(false);
  let returningToTop = false;
  let scrollRef: ScrollRef | undefined;
  let resultsRef: ViewRef | undefined;

  effect(() => {
    if (!pending() || !atBottom()) return;
    readResults();
    untracked(() => resultsRef?.reveal({ vertical: 'end', animated: false }));
  });

  function onScroll({ offset, contentSize, size }: ScrollEvent) {
    const atTop = offset.y <= 1;
    if (returningToTop && atTop) {
      returningToTop = false;
      // 提前聚焦会把输入框立即滚入视口，打断动画。
      focusInput();
    }
    atBottom.set(
      !returningToTop && offset.y + size.height >= contentSize.height - 1,
    );
    showBackToTop.set(!atTop && contentSize.height > size.height + 1);
  }

  function scrollToTop() {
    if (!scrollRef) return;
    returningToTop = true;
    atBottom.set(false);
    scrollRef.scrollTo({ y: 0, animated: true });
  }

  return {
    prepareSubmission() {
      returningToTop = false;
      atBottom.set(true);
    },
    showBackToTop,
    setScrollRef: (value: ScrollRef | undefined) => {
      scrollRef = value;
    },
    setResultsRef: (value: ViewRef | undefined) => {
      resultsRef = value;
    },
    stopReturnToTop: () => {
      returningToTop = false;
    },
    onScroll,
    scrollToTop,
  };
}
