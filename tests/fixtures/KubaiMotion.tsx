import { mount, signal, Text, View } from 'nsh';

import { Button } from '../../components/ui/button';
import { KubaiIcon } from '../../src/components/KubaiIcon';
import { useKubaiPose } from '../../src/components/KubaiIcon/motion';

function KubaiMotion() {
  const addIcon = KubaiIcon.interaction();
  const plus = useKubaiPose(() => 'plus', addIcon.active);
  const hovered = signal(false);
  const pose = useKubaiPose(() => 'circle-arrow-up', hovered);
  const names = [
    'copy',
    'circle-check',
    'circle-x',
    'play',
    'stop',
    'sidebar',
    'arrow-right',
  ] as const;
  const index = signal(0);
  const name = () => names[index()]!;
  const cycle = KubaiIcon.interaction();
  const layers = useKubaiPose(name, cycle.active);
  return (
    <View>
      <View
        testID="arrow"
        onMouseEnter={() => hovered.set(true)}
        onMouseLeave={() => hovered.set(false)}
        style={{ height: 60 }}
      >
        <Text>{String(8 + (pose()['1']?.y ?? 0))}</Text>
      </View>
      <View testID="outside" style={{ height: 60 }} />
      <KubaiIcon.RevealButton
        name="settings"
        testID="reveal"
        accessibilityLabel="打开设置"
        onPress={() => {}}
      />
      <View>
        <KubaiIcon.Button
          testID="cycle"
          interaction={cycle}
          name={name()}
          accessibilityLabel="切换图标"
          onPress={() => index.set((index() + 1) % names.length)}
        />
        <Text>{JSON.stringify(layers())}</Text>
      </View>
      <Button testID="add" {...addIcon.events} accessibilityLabel="新建提示词">
        <KubaiIcon name="plus" interaction={addIcon} />
        新建提示词
      </Button>
      <Text>{JSON.stringify(plus())}</Text>
    </View>
  );
}
mount(KubaiMotion);
