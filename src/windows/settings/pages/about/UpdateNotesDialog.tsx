import { Scroll, type ScrollRef, signal, Text, View, windowSize } from 'nsh';
import type { AppUpdate } from 'nsh/updater';

import local from '@/changelog/current.json';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { colors } from '@/lib/ui/theme';

import {
  groupChanges,
  pendingReleases,
  type Section,
} from '../../../../feature/updater/changelog';

export function previewNotes(current: string, update: AppUpdate | null) {
  const version = update?.version ?? current;
  try {
    const releases = update
      ? pendingReleases(update.notes ?? '', current, version)
      : [local];
    if (!update && local.version !== current) throw Error();
    return {
      current,
      version,
      count: releases.length,
      sections: groupChanges(releases),
    };
  } catch {
    return { current, version, count: 0, sections: [] };
  }
}

type Preview = ReturnType<typeof previewNotes>;
type Row = {
  title: string;
  count?: number;
  items?: Section['modules'][number]['items'];
};

function NotesBody(props: { preview: Preview }) {
  // 一次打开固定一份记录，后台检查不会在阅读中改变目录与滚动位置。
  const { current, version, count, sections } = props.preview;
  const rows: Row[] = sections.flatMap((section) => [
    { title: section.label, count: section.count },
    ...section.modules.map((module) => ({
      title: module.label,
      items: module.items,
    })),
  ]);
  const total = sections.reduce((sum, section) => sum + section.count, 0);
  const wide = () => windowSize().width >= 720 && (count > 1 || total >= 6);
  const selected = signal(0);
  const positions: number[] = [];
  let detail: ScrollRef | undefined;
  function locate(index: number) {
    detail?.scrollTo({ y: positions[index] ?? 0, animated: false });
    selected.set(index);
  }
  return (
    <View
      class="min-h-0 shrink flex-row"
      style={{
        height: Math.min(
          Math.max(80, windowSize().height - 210),
          wide() ? 480 : Math.min(480, 64 + rows.length * 36 + total * 42),
        ),
      }}
    >
      <If when={wide()}>
        <Scroll
          testID="notes-directory"
          style={{
            width: 156,
            flexShrink: 0,
            marginRight: 16,
            borderRightWidth: 1,
            borderRightColor: colors.border,
          }}
          contentStyle={{ paddingRight: 10, gap: 2 }}
        >
          {rows.map((row, index) => (
            <Button
              testID={`notes-link-${index}`}
              variant="ghost"
              size="sm"
              accessibilityLabel={`定位到${row.title}`}
              onPress={() => locate(index)}
              style={{
                justifyContent: 'space-between',
                paddingLeft: row.items ? 22 : 8,
                ...(selected() === index
                  ? { backgroundColor: colors.accent }
                  : {}),
              }}
            >
              <Text
                class={
                  row.items
                    ? 'min-w-0 shrink text-sm text-muted-foreground'
                    : 'min-w-0 shrink text-sm font-medium text-foreground'
                }
              >
                {row.title}
              </Text>
              {row.count ? (
                <Text class="text-xs text-muted-foreground">{row.count}</Text>
              ) : null}
            </Button>
          ))}
        </Scroll>
      </If>
      <Scroll
        testID="notes-details"
        class="min-w-0 flex-1"
        ref={(node) => {
          detail = node ?? undefined;
        }}
        onScroll={({ offset }) => {
          let index = 0;
          while (
            index + 1 < rows.length &&
            positions[index + 1] <= offset.y + 4
          )
            index++;
          selected.set(index);
        }}
        contentStyle={{ paddingRight: 8, paddingBottom: 8 }}
      >
        <View class="flex-row flex-wrap items-center gap-2 pb-2">
          <Text class="text-sm text-muted-foreground">
            {count > 1
              ? `${count} 个版本 · v${current} → v${version}`
              : `v${version}`}
          </Text>
          {count === 1 ? (
            <Text class="rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
              {current === version ? '当前版本' : '尚未安装'}
            </Text>
          ) : null}
        </View>
        {rows.map((row, index) => (
          <View
            testID={`notes-section-${index}`}
            onLayout={({ bounds }) => {
              positions[index] = bounds.origin.y;
            }}
            class="gap-2 pt-3"
          >
            {row.items ? (
              <>
                <Text class="text-sm font-medium text-muted-foreground">
                  {row.title}
                </Text>
                {row.items.map((item) => (
                  <View class="flex-row gap-2">
                    <Text class="text-sm leading-6 text-muted-foreground">
                      •
                    </Text>
                    <View class="min-w-0 flex-1 flex-row flex-wrap items-baseline gap-x-2">
                      <Text class="shrink text-sm leading-6 text-foreground">
                        {item.description}
                      </Text>
                      {count > 1 ? (
                        <Text class="text-xs text-muted-foreground">{`v${item.version}`}</Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </>
            ) : (
              <View class="flex-row items-center gap-2">
                <Text
                  role="header"
                  accessibilityLevel={2}
                  class="text-base font-semibold text-foreground"
                >
                  {row.title}
                </Text>
                <Text class="text-xs text-muted-foreground">{row.count}</Text>
              </View>
            )}
          </View>
        ))}
      </Scroll>
    </View>
  );
}

export function UpdateNotesDialog(props: {
  preview: Preview | null;
  close: () => void;
  releases: () => Promise<void>;
}) {
  return (
    <Dialog
      open={!!props.preview}
      onOpenChange={(open) => {
        if (!open) props.close();
      }}
    >
      <DialogContent
        testID="update-notes-dialog"
        accessibilityLabel="更新内容"
        width={810}
        scroll={false}
      >
        <DialogHeader>
          <DialogTitle>{`v${props.preview?.version ?? ''} 更新内容`}</DialogTitle>
        </DialogHeader>
        <Separator />
        <View class="min-h-0 shrink py-3">
          <If when={props.preview}>
            <If
              when={props.preview?.count}
              else={
                <Text class="text-sm text-muted-foreground">
                  无法完整读取更新记录，请前往发布页面查看。此问题不影响安装更新。
                </Text>
              }
            >
              <NotesBody preview={props.preview!} />
            </If>
          </If>
        </View>
        <Separator />
        <DialogFooter style={{ paddingTop: 12 }}>
          <If when={props.preview?.count === 0}>
            <Button
              variant="outline"
              onPress={() => {
                props.close();
                void props.releases();
              }}
            >
              打开发布页面
            </Button>
          </If>
          <Button testID="close-notes" onPress={props.close}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
