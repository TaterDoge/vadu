import { GripVertical, Inbox } from 'lucide';
import { computed, Scroll, signal, Text, View } from 'nsh';
import { Select } from 'nsh/base';

import { Button, buttonLook } from '@/components/ui/button';
import { Empty, EmptyDescription } from '@/components/ui/empty';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group';
import { Icon } from '@/lib/ui/icons';
import { listPopupProps, OptionRow } from '@/lib/ui/list-popup';
import { colors } from '@/lib/ui/theme';

import { KubaiIcon } from '../../../../components/KubaiIcon';
import { Settings } from '../../../../feature/settings';
import type { ProviderProfile } from '../../../../feature/settings/providers/config';
import { useProviderWorkspace } from './provider-workspace-store';

const filters = [
  { value: 'all', title: '全部状态' },
  { value: 'enabled', title: '仅已启用' },
  { value: 'disabled', title: '仅已停用' },
];

export function ProviderList(props: { compact: boolean }) {
  const { visibleProfiles, query, filter, selectedId, add } =
    useProviderWorkspace();
  const addIcon = KubaiIcon.interaction();
  const scrollY = signal(0);
  const pointerY = signal(0);
  const drag = signal<{
    rows: ProviderProfile[];
    from: number;
    startY: number;
    step: number;
  } | null>(null);
  let rowStep = 0;
  const preview = computed(() => {
    const current = drag();
    if (!current || current.rows !== visibleProfiles()) return null;
    const { rows, from, startY, step } = current;
    const delta = pointerY() + scrollY() - startY;
    const offset = Math.max(
      -from * step,
      Math.min((rows.length - 1 - from) * step, delta),
    );
    return { from, to: Math.round(from + offset / step), offset, step };
  });

  function moveProvider(from: number, to: number) {
    const rows = visibleProfiles();
    if (from === to || !rows[from] || !rows[to]) return;
    const sorted = rows.slice();
    const [moved] = sorted.splice(from, 1);
    sorted.splice(to, 0, moved);
    // 排序失败时列表仍按已保存顺序显示，不另设提示。
    void Settings.orderProfiles(sorted.map(({ id }) => id)).catch(() => {});
  }

  function startDrag(from: number, pageY: number) {
    pointerY.set(pageY);
    drag.set({
      rows: visibleProfiles(),
      from,
      startY: pageY + scrollY(),
      step: rowStep,
    });
    return true;
  }

  function dropProvider(pageY: number) {
    pointerY.set(pageY);
    const target = preview();
    drag.set(null);
    if (target) moveProvider(target.from, target.to);
  }

  function rowOffset(index: number) {
    const target = preview();
    if (!target) return 0;
    const { from, to, offset, step } = target;
    if (index === from) return offset;
    if (from < index && index <= to) return -step;
    if (to <= index && index < from) return step;
    return 0;
  }

  return (
    <View
      class={
        props.compact
          ? 'min-h-36 flex-1 gap-1 p-1'
          : 'min-h-0 w-48 shrink-0 gap-1 p-1'
      }
    >
      <InputGroup class="shrink-0" accessibilityLabel="服务商搜索与筛选">
        <InputGroupInput
          accessibilityLabel="搜索服务商"
          value={query()}
          onValueChange={(value) => query.set(value)}
          placeholder="搜索服务商"
          class="min-w-0"
        />
        <InputGroupAddon align="inline-end" style={{ paddingEnd: 0 }}>
          <Select
            {...listPopupProps({ minWidth: 112 })}
            items={filters}
            value={filter()}
            onChange={({ value }) => filter.set(value ?? 'all')}
            align="end"
            cover={false}
            trigger={
              <KubaiIcon.Button
                iconSize={22}
                accessibilityLabel="按启用状态筛选"
                name="filter"
                controlVariant={filter() !== 'all' ? 'secondary' : 'ghost'}
              />
            }
            renderItem={(item) => <OptionRow item={item} />}
          />
        </InputGroupAddon>
      </InputGroup>
      <If
        when={visibleProfiles().length > 0}
        else={
          <Empty testID="providers-list-empty" style={{ padding: 8, gap: 4 }}>
            <Icon icon={Inbox} size={18} tint={colors.mutedForeground} />
            <EmptyDescription>没有匹配的服务商</EmptyDescription>
          </Empty>
        }
      >
        <Scroll
          scrollbar={false}
          testID="providers-list-scroll"
          class="-mx-1 min-h-0 flex-1 p-1"
          contentClass="gap-2"
          onScroll={({ offset }) => scrollY.set(offset.y)}
        >
          <Each of={visibleProfiles()} key={(p) => p.id}>
            {(item, index) => (
              <View
                testID={`provider-row-${item().id}`}
                role="button"
                focusable
                accessibilityLabel={
                  item().name + (item().enabled ? '，已启用' : '，已停用')
                }
                accessibilityState={{
                  selected: selectedId() === item().id,
                }}
                accessibilityActions={[
                  ...(index() > 0 ? [{ name: 'move-up', label: '上移' }] : []),
                  ...(index() + 1 < visibleProfiles().length
                    ? [{ name: 'move-down', label: '下移' }]
                    : []),
                ]}
                onAccessibilityAction={({ actionName }) => {
                  if (actionName === 'move-up')
                    moveProvider(index(), index() - 1);
                  if (actionName === 'move-down')
                    moveProvider(index(), index() + 1);
                }}
                onPress={() => selectedId.set(item().id)}
                focusVisibleStyle={buttonLook('ghost').focusVisibleStyle}
                onLayout={({ bounds }) => {
                  // 行在无内边距的内容容器内，第二行的 y 就是排序步长。
                  if (index() === 1) rowStep = bounds.origin.y;
                }}
                class="h-9 flex-row items-center gap-2 rounded-lg pr-2 pl-1 hover:bg-accent"
                classList={{
                  'bg-muted': selectedId() === item().id,
                  'shadow-md': preview()?.from === index(),
                }}
                style={{
                  backgroundColor:
                    preview()?.from === index() ? colors.background : undefined,
                  zIndex: preview()?.from === index() ? 1 : 0,
                  transform: [{ translateY: rowOffset(index()) }],
                }}
              >
                <If when={visibleProfiles().length > 1}>
                  <View
                    testID={`provider-grip-${item().id}`}
                    class="h-full w-5 shrink-0 items-center justify-center"
                    style={{
                      cursor: preview()?.from === index() ? 'grabbing' : 'grab',
                    }}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    onStartShouldSetResponder={() => rowStep > 0}
                    onResponderGrant={({ pageY }) => startDrag(index(), pageY)}
                    onResponderMove={({ pageY }) => pointerY.set(pageY)}
                    onResponderRelease={({ pageY }) => dropProvider(pageY)}
                    onResponderTerminate={() => drag.set(null)}
                  >
                    <Icon
                      icon={GripVertical}
                      size={14}
                      tint={colors.mutedForeground}
                    />
                  </View>
                </If>
                <KubaiIcon name="server" size={16} />
                <Text
                  class="min-w-0 flex-1 text-xs text-foreground"
                  classList={{
                    'font-semibold': selectedId() === item().id,
                  }}
                  style={{
                    numberOfLines: 1,
                    textOverflow: 'ellipsis',
                    // 字形在行盒内略偏下，向上微调以对齐图标中心。
                    transform: [{ translateY: -1 }],
                  }}
                >
                  {item().name}
                </Text>
                <View
                  class={
                    'h-2 w-2 shrink-0 rounded-full ' +
                    (item().enabled ? 'bg-success' : 'bg-destructive')
                  }
                />
              </View>
            )}
          </Each>
        </Scroll>
      </If>
      <Button
        {...addIcon.events}
        accessibilityLabel="新增翻译服务商"
        onPress={add}
        variant="secondary"
        style={{ flexShrink: 0 }}
      >
        <KubaiIcon name="circle-plus" size={18} interaction={addIcon} />
      </Button>
    </View>
  );
}
