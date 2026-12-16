import {
  effect,
  reduceMotion,
  signal,
  type StyleProp,
  Text,
  type TextStyle,
  View,
} from 'nsh';

/** 流式尾部动效的缓出曲线，与 ReactBits 的 EASE_OUT 一致。 */
const EASE_OUT = 'cubic-bezier(0.33, 1, 0.68, 1)';

/** 不按空格分词的文字（中日韩等）逐字拆成独立片段。 */
const UNSPACED = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/;

export interface BlurPieceValue {
  readonly text: string;
  readonly rank: number;
}

/** 按词或按字拆分文本，空白原样保留且不参与错开。 */
export function blurPieces(text: string): BlurPieceValue[] {
  let rank = 0;
  return text.split(/(\s+)/).flatMap((part) => {
    if (!part) return [];
    if (!part.trim()) return [{ text: part, rank: -1 }];
    const chars = Array.from(part);
    return (chars.some((char) => UNSPACED.test(char)) ? chars : [part]).map(
      (value) => ({ text: value, rank: rank++ }),
    );
  });
}

export interface BlurTextProps {
  readonly text: string;
  readonly class?: string;
  readonly style?: StyleProp<TextStyle>;
  readonly testID?: string;
  readonly delay?: number;
  readonly duration?: number;
  readonly blur?: number;
  readonly distance?: number;
}

/** 文本逐词从模糊上方落入原位，减少动效时直接显示。 */
export function BlurText(props: BlurTextProps) {
  return (
    <Text class={props.class} style={props.style} testID={props.testID}>
      <Each
        of={blurPieces(props.text)}
        key={(piece, index) => `${index}:${piece.text}`}
      >
        {(piece) => (
          <BlurPiece
            text={piece().text}
            rank={piece().rank}
            delay={props.delay ?? 200}
            duration={props.duration ?? 350}
            blur={props.blur ?? 10}
            distance={props.distance ?? 50}
          />
        )}
      </Each>
    </Text>
  );
}

function BlurPiece(props: {
  readonly text: string;
  readonly rank: number;
  readonly delay: number;
  readonly duration: number;
  readonly blur: number;
  readonly distance: number;
}) {
  if (props.rank < 0) return <Text>{props.text}</Text>;
  const shown = signal(reduceMotion());
  effect(() => {
    if (shown()) return;
    // 先画一帧模糊透明状态，再切到目标状态触发过渡。
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => shown.set(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  });
  return (
    <View
      copyText={props.text}
      style={{
        filter: shown() ? 'blur(0px)' : `blur(${props.blur}px)`,
        opacity: shown() ? 1 : 0,
        transform: [{ translateY: shown() ? 0 : -props.distance }],
        transitionProperty: 'filter, opacity, transform',
        transitionDuration: props.duration,
        transitionTimingFunction: EASE_OUT,
        transitionDelay: props.rank * props.delay,
      }}
    >
      <Text>{props.text}</Text>
    </View>
  );
}
