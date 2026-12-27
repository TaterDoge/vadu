import { cleanup, effect, Text, untracked } from 'nsh';

import type { TranslationSession } from '../../../app/translation-session';
import { KubaiIcon } from '../../../components/KubaiIcon';
import { useTranslationWorkspace } from '../translation-workspace';

export function Pronunciation(props: {
  session: TranslationSession;
  label: string;
  text: string;
}) {
  const { speech } = useTranslationWorkspace();
  const id = Symbol(props.label);
  const controls = () =>
    speech.controls(id, props.text, props.session.sourceLanguage());
  effect(() => {
    props.session.input();
    props.session.open();
    cleanup(() => untracked(() => speech.stop(id)));
  });
  return (
    <>
      <KubaiIcon.Button
        name={controls()?.playing ? 'pause' : 'volume-1'}
        size="sm"
        disabled={!controls() || !props.text}
        accessibilityLabel={
          (controls()?.playing ? '停止朗读' : '朗读') + props.label
        }
        onPress={() => controls()?.toggle()}
      />
      <If when={controls()?.failed}>
        <Text role="alert" class="text-xs text-destructive">
          朗读失败
        </Text>
      </If>
    </>
  );
}
