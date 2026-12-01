// Shared field state: the state a `Field` gives its label, title, description and controls.
// A control joins this with its own state, so the same check reads both.

import type { JSX, ViewRef } from 'nsh';
import { cleanup, context, effect, signal } from 'nsh';

import type { Live } from './utils';
import { read } from './utils';

/** The state a wrapping `Field` contributes to its parts and controls. */
export interface FieldState {
  /** The field lays its label out beside the control. */
  horizontal: Live<boolean>;
  /** The field's value does not pass the app's checks. */
  invalid: Live<boolean>;
  /** The field cannot be used. */
  disabled: Live<boolean>;
  /** The controls mounted in this field, by their `id`, for a `FieldLabel` without `htmlFor`. */
  target?: FieldTargetSlot;
  /** The views that describe its controls: its description and its error. */
  describes?: FieldDescribeSlot;
}

/** The views that describe a field's controls: filled by `FieldDescription` and `FieldError` as they mount. */
export interface FieldDescribeSlot {
  /** The help line's view, when one is mounted. */
  description(): ViewRef | undefined;
  /** The error's view, when one is mounted and shows a message. */
  error(): ViewRef | undefined;
  /** Publishes the help line's view while it is mounted; the returned function takes it away. */
  addDescription(view: ViewRef): () => void;
  /** Publishes the error's view while it is mounted and shows a message; the returned function takes it away. */
  addError(view: ViewRef): () => void;
}

/** A field's control ids: filled by the controls as they mount, read by its label. */
export interface FieldTargetSlot {
  /** The ids of the controls mounted in the field. */
  ids(): string[];
  /** Adds a control's id while it is mounted; the returned function removes it. */
  add(id: string): () => void;
}

/** The state a control reads from a wrapping `Field`, with its own state joined in. */
export interface JoinedFieldState {
  horizontal(): boolean;
  invalid(): boolean;
  disabled(): boolean;
  /** The ids of the field's mounted controls, when there is a wrapping field. */
  target?: FieldTargetSlot;
  /** The views that describe its controls, when there is a wrapping field. */
  describes?: FieldDescribeSlot;
}

/** `FieldStateProvider`'s props: the state and the field's parts. */
export interface FieldStateProviderProps extends FieldState {
  /** The field's parts and controls. */
  children?: JSX.Element;
}

const FieldContext = context<FieldState | null>(null);

/** Provides a field's state to its parts and controls. Each value stays live. */
export function FieldStateProvider(
  props: FieldStateProviderProps,
): JSX.Element {
  const mounted = signal<{ id: string; token: object }[]>([]);
  const target: FieldTargetSlot = props.target ?? {
    ids: () => mounted().map((entry) => entry.id),
    add: (id) => {
      const token = {};
      mounted.update((list) => [...list, { id, token }]);
      return () =>
        mounted.update((list) => list.filter((entry) => entry.token !== token));
    },
  };
  const description = signal<ViewRef | undefined>(undefined);
  const error = signal<ViewRef | undefined>(undefined);
  const describes: FieldDescribeSlot = props.describes ?? {
    description: () => description(),
    error: () => error(),
    addDescription: (view) => {
      description.set(view);
      return () => {
        if (description() === view) description.set(undefined);
      };
    },
    addError: (view) => {
      error.set(view);
      return () => {
        if (error() === view) error.set(undefined);
      };
    },
  };
  const state: FieldState = {
    horizontal: () => !!read(props.horizontal),
    invalid: () => !!read(props.invalid),
    disabled: () => !!read(props.disabled),
    target,
    describes,
  };
  return (
    <FieldContext.Provider value={state}>
      {props.children}
    </FieldContext.Provider>
  );
}

/**
 * Reads the wrapping field's state, or the state of a field that is not there: a control used on
 * its own keeps its own state alone.
 */
export function useFieldState(): JoinedFieldState {
  const field = FieldContext();
  return {
    horizontal: () => !!read(field?.horizontal ?? false),
    invalid: () => !!read(field?.invalid ?? false),
    disabled: () => !!read(field?.disabled ?? false),
    target: field?.target,
    describes: field?.describes,
  };
}

/** The control-id slot of a wrapping field, when there is one. */
export function useFieldTarget(): FieldTargetSlot | undefined {
  return read(FieldContext())?.target;
}

/** Joins a control's own state with the field's: either one marks it. */
export function joinFieldState(own: {
  invalid?: Live<boolean>;
  disabled?: Live<boolean>;
}) {
  const field = useFieldState();
  return {
    horizontal: () => field.horizontal(),
    invalid: () => !!read(own.invalid) || field.invalid(),
    disabled: () => !!read(own.disabled) || field.disabled(),
    target: field.target,
    describes: field.describes,
  };
}

/**
 * The view that describes a control in this field, live: its error while the field is invalid and
 * shows one, otherwise its help line. Undefined when the field has neither.
 */
export function useFieldDescribedBy(): () => ViewRef | undefined {
  const field = FieldContext();
  return () => {
    const describes = field?.describes;
    if (!field || !describes) return undefined;
    return (
      (read(field.invalid) ? describes.error() : undefined) ??
      describes.description()
    );
  };
}

/**
 * Publishes a part's view as one that describes the field's controls: `description` for the help
 * line, `error` for the error. Returns the ref to put on the part's view; a part outside a `Field`
 * still gets a ref, which describes nothing.
 */
export function useFieldDescribe(
  part: 'description' | 'error',
): (view: ViewRef | null) => void {
  const field = FieldContext();
  const view = signal<ViewRef | undefined>(undefined);
  effect(() => {
    const node = view();
    const describes = field?.describes;
    if (!node || !describes) return;
    cleanup(
      part === 'description'
        ? describes.addDescription(node)
        : describes.addError(node),
    );
  });
  return (node) => view.set(node ?? undefined);
}
