import { type InputRef, signal } from 'nsh';

export function useTranslationInput() {
  const source = signal('');
  let ref: InputRef | undefined;

  return {
    source: () => source(),
    setSource: (text: string) => source.set(text),
    setRef(node: InputRef | undefined) {
      ref = node;
    },
    focus: () => ref?.focus(),
  };
}
