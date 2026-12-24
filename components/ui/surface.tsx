// A panel an app draws itself, on one of the theme's surfaces or materials.

import type {
  AccessibilityRole,
  JSX,
  StyleProp,
  ViewProps,
  ViewStyle,
} from 'nsh';
import { platform, split } from 'nsh';

import { cardSurface, SurfaceFrame } from '../../lib/ui/surface-look';
import {
  control,
  type MaterialName,
  type ResolvedSurface,
  resolveSurface,
  rounded,
  shape,
  surfaceBorderWidth,
  type SurfaceLayerName,
  type ViewSurfaceRole,
} from '../../lib/ui/theme';

/** A surface in the page: `card` holds content, `inset` is sunk into what holds it. */
type InFlowSurfaceProps = {
  /** The surface in the page: `card` holds content, `inset` is a well sunk into it.
   * @default "card"
   */
  readonly role?: ViewSurfaceRole;
  readonly layer?: never;
  readonly material?: never;
  readonly popup?: never;
  readonly interactive?: never;
};

/** A surface over the page, in a stacking layer. */
type LayerSurfaceProps = {
  /** The layer over the page: `chrome` the window's frame, `dock` a control over a picture, `modal`,
   * `popover`, `toast` or `tooltip`. It names the look; it does not float the view. */
  readonly layer: SurfaceLayerName;
  /** The material, by its name in the theme's table (`packages/theme/materials.ts`), over the one the
   * theme gives the layer; `null` draws no material and paints the layer's own Solid opaque fill.
   * Otherwise the material follows the platform ladder: system material, CSS fill, then Solid. */
  readonly material?: MaterialName | null;
  /** The view is the panel an anchored `Overlay` floats: on the desktops a window of its own, so it
   * takes the system's popup material rather than blending with the view it is laid in.
   * @default false
   */
  readonly popup?: boolean;
  /** The surface is a control: system glass answers a press by itself. It changes nothing where no
   * glass is drawn, and does not make the view pressable.
   * @default false
   */
  readonly interactive?: boolean;
  readonly role?: never;
};

/**
 * Props of `Surface`: every view prop, and either a `role` in the page or a `layer` over it. The
 * view's accessibility role is `accessibilityRole`, as `role` is the surface's own.
 */
export type SurfaceProps = Omit<ViewProps, 'role' | 'style' | 'children'> &
  (InFlowSurfaceProps | LayerSurfaceProps) & {
    /** Draw the surface's shadow; `false` where what holds it draws one or clips it.
     * @default true
     */
    readonly elevation?: boolean;
    /** What the view is for assistive technologies (a view's `role`). */
    readonly accessibilityRole?: AccessibilityRole | null;
    /** Over the surface's own style: its padding, its size, other corners. */
    readonly style?: StyleProp<ViewStyle>;
    /** The content, in the surface. */
    readonly children?: JSX.Element;
  };

/**
 * A view painted as one of the theme's surfaces: its fill or material, its edge, its corners and its
 * shadow. It has no padding of its own. A material inside another glass surface draws its Solid
 * opaque fill, so glass is never laid on glass; `material={null}` draws that Solid fill directly.
 */
export function Surface(props: SurfaceProps) {
  const [, rest] = split(props, [
    'role',
    'layer',
    'material',
    'popup',
    'interactive',
    'elevation',
    'accessibilityRole',
    'class',
    'style',
    'children',
  ]);
  // Read where the view draws, not into a local, so the surface follows a theme switch.
  const look = (): ResolvedSurface =>
    props.layer === undefined
      ? resolveSurface({
          role: props.role ?? 'card',
          elevation: props.elevation,
        })
      : resolveSurface({
          layer: props.layer,
          elevation: props.elevation,
          interactive: props.interactive,
          material: props.material,
          host: props.popup && platform.desktop ? 'popup' : 'view',
        });
  const skin = (): ViewStyle =>
    props.layer === undefined && (props.role ?? 'card') === 'card'
      ? cardSurface({ elevation: props.elevation })
      : { ...frameOf(look(), props.layer), ...look().materialStyle };
  return (
    <SurfaceFrame
      {...rest}
      look={look()}
      skin={skin()}
      role={props.accessibilityRole ?? undefined}
      class={props.class}
      style={props.style}
    >
      {props.children}
    </SurfaceFrame>
  );
}

// Private helpers

/** The corners each layer's own components wear, and the width of its edge. The window's frame
 * (`chrome`) meets the window's edges: it has neither. */
function frameOf(
  look: ResolvedSurface,
  layer: SurfaceLayerName | undefined,
): ViewStyle {
  if (layer === 'chrome') return {};
  return {
    ...rounded(cornerOf(layer)),
    borderWidth: surfaceBorderWidth(
      look.materialStyle.borderColor as string | undefined,
    ),
  };
}

function cornerOf(
  layer: Exclude<SurfaceLayerName, 'chrome'> | undefined,
): number {
  switch (layer) {
    case 'modal':
      return shape.modal;
    case 'popover':
    case 'toast':
      return control('popup').corner;
    case 'dock':
      return shape.container;
    default:
      return shape.control;
  }
}
