// Shared label targets: the actions a control with an `id` offers a `Label` while it is mounted,
// and the name such a label gives it for screen readers.

import { cleanup, effect, signal, untracked } from 'nsh';

import { useFieldTarget } from './field-state';

/** What a label's press asks its control to do. */
export interface LabelTarget {
  /** Takes the keyboard focus: a text field, a select's trigger, a slider. */
  focus?: () => void;
  /** Asks for the control's next value through its own change event: a checkbox, a switch, a radio. */
  press?: () => void;
}

/** The key a control registers under: its `id`, or the one its `Field` gives it. */
export type LabelKey = () => string | undefined;

/** One mounted registration. A token keeps a cleanup from removing another's entry. */
interface Entry extends LabelTarget {
  id: string;
  token: object;
}

const registered = new Map<string, Entry>();

/** The text each label gives the control under a key. Absent while no label names it. */
const names = signal<Record<string, string | undefined>>({});

/** Names a control without an `id` inside a `Field`, so its `FieldLabel` can still reach it. */
let unnamed = 0;

/** Adds a control under `id`, returning the function that removes just this registration. */
function add(id: string, actions: LabelTarget): () => void {
  const entry: Entry = { id, token: {}, ...actions };
  registered.set(id, entry);
  return () => {
    if (registered.get(id) === entry) registered.delete(id);
  };
}

/** Gives the control under `key` the name `name`, returning the function that takes it away. */
function publish(key: string, name: string): () => void {
  names.update((all) => ({ ...all, [key]: name }));
  return () => {
    if (names()[key] !== name) return;
    names.update((all) => {
      const next = { ...all };
      delete next[key];
      return next;
    });
  };
}

/**
 * Registers a control's actions for as long as it is mounted, and returns the key it registered
 * under — what `useLabelName` reads its name by. A control inside a `Field` also adds its `id` to
 * the field's slot, so a `FieldLabel` without `htmlFor` can find its one control. A control without
 * an `id` inside a `Field` is registered under a name of its own. A changed `id` replaces the old
 * registration; both go away when the control does.
 */
export function useLabelTarget(
  id: () => string | undefined,
  actions: LabelTarget,
): LabelKey {
  const field = useFieldTarget();
  const own = field ? `field-control-${++unnamed}` : undefined;
  effect(() => {
    const name = id() ?? own;
    if (!name) return;
    const remove = add(name, actions);
    // The field's id list is only a place to look on a press; registering here must not make
    // this effect depend on that list, or each registration would undo the one before it.
    const removeFromField = untracked(() => field?.add(name));
    cleanup(() => {
      remove();
      untracked(() => removeFromField?.());
    });
  });
  return () => id() ?? own;
}

/**
 * The name a label gives the control under `key`, live: undefined while no label names it, so the
 * control keeps what the app passed.
 */
export function useLabelName(key: LabelKey): () => string | undefined {
  return () => {
    const id = key();
    return id == null ? undefined : names()[id];
  };
}

/**
 * Publishes a label's text as the name of the control it names — the control under `target`'s key.
 * Only a string is a name: other content (an icon, a note) has nothing to publish. A press still
 * goes through `pressLabelTarget`.
 */
export function useLabelPublish(
  target: () => string | undefined,
  text: () => string | undefined,
): void {
  effect(() => {
    const id = target();
    const name = text();
    if (id == null || name == null) return;
    cleanup(publish(id, name));
  });
}

/** Calls the action of the control a label names: its toggle, or its focus. Nothing when no control is mounted under that `id`. */
export function pressLabelTarget(id: string): void {
  const target = registered.get(id);
  if (target?.press) target.press();
  else target?.focus?.();
}
