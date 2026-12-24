/**
 * Theme v7 schema and sparse inheritance builder (`docs/theme.md`).
 *
 * A theme is five orthogonal TypeScript layers derived from one `base` theme via `defineTheme()`:
 * 1. `tokens`   — the core CSS variables compiled into `theme.json`, including `font-sans` / `font-mono`
 * 2. `metrics`  — pointer/touch dimensions, icon sizes, strokes, and per-role font weight/tracking
 * 3. `surfaces` — 9 semantic surface layers + per-appearance elevation scales (no finish-fields allowlist)
 * 4. `feedback` & `motion` — unified hover/press/focus/disabled feedback primitives and motion timings/presets
 * 5. `controls` — 19 sparse control slots with numerical/degenerate defaults (no theme-ID branches)
 *
 * L1 `ThemeParadigm` (`paradigm.ts`) is an authoring shorthand. `defineTheme` expands it into these
 * L2 fields and does not store `paradigm` on the resolved `ThemeSpec`.
 */

import {
  hasMaterial,
  type MaterialName,
  type MaterialOverride,
  mergeMaterial,
} from './materials';
import { mergeSpec } from './merge-spec';
import {
  expandParadigm,
  type ParadigmPatch,
  type ThemeParadigm,
} from './paradigm';
import {
  evaluateRelativeOklch,
  parseOklchValue,
  parseRelativeOklch,
} from './relative-color';
import { applySeeds, type ThemeSeeds } from './seeds';

/** Both appearances. */
export type Mode = 'light' | 'dark';

/** Appearance pair. */
export interface Appearance<T> {
  readonly light: T;
  readonly dark: T;
}

/** Input-tier pair: desktop pointer vs touch screen. */
export interface Tiered<T> {
  readonly pointer: T;
  readonly touch: T;
}

export type TieredOrFlat<T> = T | Tiered<T>;
export type ModeOrFlat<T> = T | Appearance<T>;

/** The 19 core per-appearance color keys in `theme.json`. */
export type CoreColorKey =
  | 'background'
  | 'card'
  | 'popover'
  | 'muted'
  | 'foreground'
  | 'muted-foreground'
  | 'primary'
  | 'primary-foreground'
  | 'primary-ink'
  | 'secondary'
  | 'accent'
  | 'border'
  | 'line'
  | 'input'
  | 'ring'
  | 'info'
  | 'success'
  | 'warning'
  | 'destructive';

/** The appearance-invariant color keys a theme states in `theme.json`. */
export type FixedColorKey = 'scrim';

/** Standard status tone keys. */
export type ToneColorKey = 'info' | 'success' | 'warning' | 'destructive';

/**
 * Paired foreground keys emitted for the surfaces and the `secondary` / `accent` fills. Optional in
 * source; a theme that says nothing gets `var(--foreground)`.
 */
export type PairedForegroundKey =
  | 'card-foreground'
  | 'popover-foreground'
  | 'secondary-foreground'
  | 'accent-foreground';

/** The 5 chart series keys, derived from `primary`, `info`, `success`, `warning` and `destructive`. */
export type ChartColorKey =
  'chart-1' | 'chart-2' | 'chart-3' | 'chart-4' | 'chart-5';

/** Keys `theme.json` derives instead of reading them from a palette. */
export type DerivedColorKey = PairedForegroundKey | ChartColorKey;

/** The 28 per-appearance color keys in `theme.json`: 19 core, 4 paired inks, 5 chart. */
export type AppearanceColorKey = CoreColorKey | DerivedColorKey;

/** Any color key a recipe may reference: the core and fixed keys, plus the paired inks. */
export type AnyColorKey = CoreColorKey | FixedColorKey | PairedForegroundKey;

/** Palette written by each theme per appearance. */
export interface CorePalette {
  readonly background: string;
  readonly card: string;
  readonly popover: string;
  readonly muted: string;
  readonly foreground: string;
  readonly 'muted-foreground': string;
  readonly primary: string;
  readonly 'primary-foreground': string;
  /**
   * Ink for the accent used as text, icons, indicators and edges; omitted, `var(--primary)`.
   * `primary` stays the emphasis fill.
   */
  readonly 'primary-ink'?: string;
  readonly secondary: string;
  readonly accent: string;
  readonly border: string;
  readonly line: string;
  readonly input: string;
  readonly ring: string;
  readonly info: string;
  readonly success: string;
  readonly warning: string;
  readonly destructive: string;
  /** Optional ink for the surface fills; omitted, `var(--foreground)`. */
  readonly 'card-foreground'?: string;
  readonly 'popover-foreground'?: string;
  readonly 'secondary-foreground'?: string;
  readonly 'accent-foreground'?: string;
}

/**
 * Reference to a color inside theme recipes. A color derived from a role is written as a relative
 * expression, not a literal: `oklch(from {token} <L> <C> <H> [/ <A>])`, where each channel is a
 * keyword (`l`, `c`, `h`; `alpha` for alpha), a number, or `calc(<keyword> +|-|* <number>)`.
 */
export type ColorExpr =
  | AnyColorKey
  | (string & {})
  | { readonly color: AnyColorKey; readonly alpha: number }
  | { readonly tint: 'primary' | ToneColorKey; readonly alpha?: number };

/**
 * Reference to a surface, control face, or color in a control slot. `{ surface }` takes that
 * surface layer's fill, so a groove that is a theme's inset well is written
 * `{ surface: "inset" }`; `{ face }` takes one of the controls' own faces.
 */
export type ControlFaceRole = 'primary' | 'raised';

export type FaceExpr =
  | ColorExpr
  | { readonly surface: SurfaceRole }
  | { readonly face: ControlFaceRole };

/** A shade reference takes a structural surface or a control face, or draws none. */
export type ShadeExpr =
  SurfaceRole | { readonly face: ControlFaceRole } | 'none';

/**
 * One edge on a control slot: a stroke `width` points wide in `color`, or no edge when `color` is
 * `"none"`. A zero `width` draws no stroke either; a switch uses that per state (off has a rim, on
 * does not in the overlay themes). A width is resolved to whole device pixels like
 * `metrics.stroke`, so an edge under a point is exactly one device pixel.
 */
export interface EdgeSpec {
  readonly color: ModeOrFlat<ColorExpr | 'none'>;
  readonly width: TieredOrFlat<number>;
}

/** Elevation shadow scale per appearance. */
export interface ElevationScale {
  readonly sm: string | null;
  readonly md: string | null;
  readonly lg: string | null;
  readonly xl: string | null;
  readonly inset: string | null;
  readonly edgeSurface?: string | null;
  readonly edgeAccent?: string | null;
}

export type ShadowPart = keyof ElevationScale;
export type ShadowExpr =
  ShadowPart | readonly ShadowPart[] | (string & {}) | null;

/** NSH `glassEffect`'s non-`none` values (without `interactive`). */
export type GlassEffectName = 'regular' | 'clear';

/** One inner-light layer: an inset `boxShadow` (`inset <x> <y> <blur> <spread> <color>`). */
export interface SheenSpec {
  readonly x?: number;
  readonly y: number;
  readonly blur: number;
  readonly spread?: number;
  readonly color: ColorExpr;
}

/** One colour stop of a gradient fill; `at` is a fraction of the gradient line, or a `[start, end]` pair in points. */
export interface GradientStop {
  readonly color: ColorExpr;
  readonly at?: number | readonly [start: number, end: number];
}

/** A structured gradient layer (every stop a `ColorExpr`, so contrast can read each one). `angle` is in degrees. */
export type GradientSpec =
  | {
      readonly type: 'linear';
      readonly angle?: number;
      readonly repeating?: boolean;
      readonly stops: readonly GradientStop[];
    }
  | {
      readonly type: 'radial';
      readonly shape?: 'circle' | 'ellipse';
      /** CSS `<size> at <position>`, e.g. `"90% 70% at 15% 10%"`. */
      readonly position?: string;
      readonly repeating?: boolean;
      readonly stops: readonly GradientStop[];
    };

/** The 7 pure structural surfaces (`hover`, `pressed`, `disabled` live in `feedback`; `thumb`, `tabs.indicator` and the control faces in controls). */
export type SurfaceRole =
  'card' | 'chrome' | 'inset' | 'overlay' | 'modal' | 'hint' | 'glass';

export interface SurfaceLayer {
  /** The surface's fill. A surface role's fill is opaque (alpha 1). */
  readonly background?: ColorExpr | null;
  readonly foreground?: ColorExpr;
  readonly gradient?: string | null;
  readonly border?: ColorExpr | null;
  /** A top or bottom stroke apart from `border`, as that side's border color. */
  readonly borderTop?: ColorExpr | null;
  readonly borderBottom?: ColorExpr | null;
  readonly shadow?: ShadowExpr;
  /** Inner light layers, drawn as inset `boxShadow` before the layer's own shadow. */
  readonly sheen?: readonly SheenSpec[];
  /** Material on this surface (`chrome`, `overlay`, `modal`, `hint`, `glass`). */
  readonly material?: MaterialName | null;
  /** Android elevation (points). */
  readonly elevation?: number | null;
}

export interface SurfaceSpec extends SurfaceLayer {
  readonly light?: Partial<SurfaceLayer>;
  readonly dark?: Partial<SurfaceLayer>;
}

/** The roles that may carry material. */
export type GlassRole = 'chrome' | 'overlay' | 'modal' | 'hint' | 'glass';

type SurfaceLayerFor<R extends SurfaceRole> = Omit<SurfaceLayer, 'material'> &
  (R extends GlassRole
    ? { readonly material?: MaterialName | null }
    : { readonly material?: never });

/** A surface role's spec: material only on the roles that allow it. */
export type RoleSurfaceSpec<R extends SurfaceRole> = SurfaceLayerFor<R> & {
  readonly light?: Partial<SurfaceLayerFor<R>>;
  readonly dark?: Partial<SurfaceLayerFor<R>>;
};

/** A control face's spec: the same layer fields as a surface, without material. */
export type ControlFaceSpec = Omit<SurfaceLayer, 'material'> & {
  readonly light?: Partial<Omit<SurfaceLayer, 'material'>>;
  readonly dark?: Partial<Omit<SurfaceLayer, 'material'>>;
};

export interface Steps {
  readonly sm: number;
  readonly md: number;
  readonly lg: number;
}

export type TypeRole =
  | 'micro'
  | 'caption'
  | 'detail'
  | 'body'
  | 'label'
  | 'title'
  | 'headline'
  | 'display';

export interface TypographyMetric {
  readonly fontWeight: number;
  readonly letterSpacing: number;
}

export type EasingName =
  | 'linear'
  | 'out-cubic'
  | 'in-cubic'
  | 'in-out-cubic'
  | 'standard'
  | 'soft-settle'
  | 'emphasized-decelerate'
  | 'emphasized-accelerate'
  | 'decelerate'
  | 'accelerate'
  | 'point-to-point';

export interface TimingSpec {
  readonly duration: number;
  readonly easing: EasingName;
}

export interface TokensSpec {
  /**
   * Font families emitted into `theme.json` `cssVars.theme`.
   * Omitted families compile to `font-sans: system-ui` and `font-mono: monospace`.
   */
  readonly font?: {
    readonly sans?: string;
    readonly mono?: string;
  };
  readonly radius: {
    readonly control: number;
    readonly container: number;
    readonly modal: number;
    readonly curve: 'continuous' | 'circular';
  };
  readonly fixed: {
    readonly scrim: string;
  };
  readonly light: CorePalette;
  readonly dark: CorePalette;
  /** Default translucent alpha used by `tints.*` (`color-mix(in srgb, token N%, transparent)`). */
  readonly tintAlpha: Appearance<number>;
  /** Optional solid/custom tint overrides per appearance/tone (e.g. Material/WinUI tonal surfaces). */
  readonly tints?: Partial<
    Appearance<Partial<Record<'primary' | ToneColorKey, string>>>
  >;
}

export interface MetricsSpec {
  readonly height: Tiered<Steps>;
  readonly icon: Tiered<Steps>;
  readonly density: Tiered<{ readonly pad: number; readonly gap: number }>;
  readonly control: Tiered<{ readonly padding: number; readonly gap: number }>;
  readonly item: Tiered<{
    /** The row's fill inset from the list's edge. */
    readonly inset: number;
    /** The row's fill inset to its text. */
    readonly pad: number;
    /** The list's room above its first row and below its last: a full-bleed list's 8 (Material),
     * every other theme's `inset`. */
    readonly bleed: number;
  }>;
  readonly hit: Tiered<number>;
  /**
   * Stroke widths in points: `hairline` is the thinnest line, `control` a control's edge. The runtime
   * resolves both to whole device pixels — under a point is exactly one device pixel, one point and
   * wider rounds to the nearest — so a theme states the line it means, not the pixels of one screen.
   * `0` draws nothing.
   */
  readonly stroke: { readonly hairline: number; readonly control: number };
  readonly typography: Record<TypeRole, TypographyMetric>;
}

export interface FeedbackSpec {
  readonly hover: {
    /** State-layer ink wash opacity (> 0 draws overlay instead of swapping fill). */
    readonly overlay: number;
    /** Generic hover background fill (`hovered()`). */
    readonly fill: ModeOrFlat<ColorExpr>;
    /** Raised control hover surface overrides. */
    readonly surface: SurfaceSpec;
    /** A filled control's face opacity under the pointer (`1` keeps it). */
    readonly faceOpacity: number;
    /** The wash a bare destructive control takes under the pointer, in `destructive`. */
    readonly destructiveTint: number;
    /** How far a control grows under the pointer (`1` keeps it still). */
    readonly grow: number;
  };
  readonly press: {
    /** Transform scale when pressed (`1` disables press sink). */
    readonly scale: number;
    /** The scale a compact control (an icon button, a choice box) sinks to; `scale` of `1` keeps it still too. */
    readonly compactScale: number;
    /** Vertical press travel in points (`0` by default; extensible). */
    readonly translateY: number;
    /**
     * Extra scale along a mouse drag at full reach, as a fraction (`0` keeps the shape; `0.12` is
     * 12% longer). Touch, keyboard and screen-reader presses take the sink only.
     */
    readonly stretch: number;
    /** How far the control may travel toward a mouse pointer, in points (`0` pins it). */
    readonly follow: number;
    /** Pressed state-layer ink wash opacity. */
    readonly overlay: number;
    /** The ink a press lays on a control that paints no surface of its own, at this opacity. */
    readonly tint: number;
    /** The wash a destructive control takes while pressed, in `destructive`. */
    readonly destructiveTint: number;
    /** Pressed surface of a neutral control (a secondary button or a raised surface). */
    readonly surface: SurfaceSpec;
    /** Filled primary button/control press behavior. */
    readonly primary: {
      readonly opacity: number;
      /** The fill it takes while pressed; omitted, the primary face's own. */
      readonly face?: ModeOrFlat<ColorExpr> | null;
      /** The ink on that fill; omitted, the primary face's own. */
      readonly ink?: ModeOrFlat<ColorExpr> | null;
    };
  };
  readonly focus: {
    readonly style: 'halo' | 'outline' | 'double';
    readonly width: number;
    readonly offset: number;
    /** Alpha of a `halo` ring (0..1), default 0.3; `outline` and `double` rings are solid. */
    readonly haloOpacity?: number;
    /** Inner separator line for `"double"` focus rings. */
    readonly innerColor?: ModeOrFlat<ColorExpr>;
  };
  readonly disabled: {
    readonly contentOpacity: number;
    /**
     * A disabled row that is itself a trigger (a submenu's) dims this far: deeper than
     * `contentOpacity`, since the row takes no presses at all.
     */
    readonly triggerOpacity: number;
    /** When true, disabled surfaces swap to `disabled.surface` rather than dimming resting surface. */
    readonly replaceFace: boolean;
    readonly surface: SurfaceSpec;
  };
  readonly passive: {
    readonly restOpacity: number;
    readonly pressedOpacity: number;
    /** A read-only value's ink, over the page's text colour. */
    readonly valueOpacity: number;
  };
}

/** Physics spring parameters for native NSH motion (`stiffness`, `damping`, optional `mass`). */
export interface MotionSpringSpec {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass?: number;
}

/** Named physics springs a preset can point at (`motion.springs`). */
export type SpringRole = 'snappy' | 'smooth' | 'bouncy';

/**
 * One spring per role. A missing (or `null`) role falls back to `motion.spring`.
 * The object itself is not atomic, so a patch can replace or clear a single role.
 */
export interface MotionSpringsSpec {
  readonly snappy?: MotionSpringSpec | null;
  readonly smooth?: MotionSpringSpec | null;
  readonly bouncy?: MotionSpringSpec | null;
}

/** Built-in transition style used when switching themes at runtime (`selectTheme`). */
export type ThemeSwitchKind = 'none' | 'fade' | 'dissolve' | 'radial-wipe';

export interface MotionSpec {
  /** Instant state color and opacity feedback: the quickest step. */
  readonly instant: TimingSpec;
  /** Press and control state feedback. */
  readonly fast: TimingSpec;
  /** Entering surfaces, menus and dialogs; moving into place. */
  readonly base: TimingSpec;
  /** Reveals, menus and dialogs playing in. */
  readonly slow: TimingSpec;
  /** Large surfaces and theme washes. */
  readonly slower: TimingSpec;
  /** Base spring. `null` clears one inherited from the extended theme. */
  readonly spring?: MotionSpringSpec | null;
  /** Named springs. Each role replaces as a whole (`MotionSpringSpec` is atomic); `null` clears that role. */
  readonly springs?: MotionSpringsSpec;
  readonly presets: {
    readonly popoverEnter: {
      readonly fromScale: number;
      readonly fromY: number;
      /** Backdrop blur the surface enters from, in points. */
      readonly fromBlur?: number;
      readonly timing: 'fast' | 'base';
      /** `true` uses `motion.spring`; a role uses `motion.springs`; `false` clears an inherited spring. */
      readonly spring?: boolean | SpringRole;
    };
    readonly dialogEnter: {
      readonly fromScale: number;
      readonly fromY: number;
      /** Backdrop blur the surface enters from, in points. */
      readonly fromBlur?: number;
      readonly timing: 'fast' | 'base' | 'slow';
      /** `true` uses `motion.spring`; a role uses `motion.springs`; `false` clears an inherited spring. */
      readonly spring?: boolean | SpringRole;
    };
    readonly indicatorGlide: {
      readonly timing: 'fast' | 'base';
      /** `true` uses `motion.spring`; a role uses `motion.springs`; `false` clears an inherited spring. */
      readonly spring?: boolean | SpringRole;
    };
    /** Panel reveal (`Accordion` / `Collapsible`). Omitted themes keep the host default. */
    readonly reveal?: {
      /** `false` clears an inherited spring. */
      readonly spring?: boolean | SpringRole;
    };
    /** Press feedback. Omitted timing falls back to `motion.instant`; omitted spring keeps the CSS transition. */
    readonly press?: {
      readonly timing?: TimingSpec;
      /** `false` clears an inherited spring. */
      readonly spring?: boolean | SpringRole;
    };
    /** Looping spinner rotation. */
    readonly spin: TimingSpec;
    /** Looping pulse (skeletons, pending titles, streaming carets). */
    readonly pulse: TimingSpec;
    /** Indeterminate bar sweep, back and forth across the track. */
    readonly sweep: TimingSpec;
    /** Attention shake for rejected input. */
    readonly shake: TimingSpec;
    readonly themeSwitch: {
      readonly kind: ThemeSwitchKind;
      readonly duration: number;
    };
  };
}

export type SlotCorner = number | 'control' | 'container' | 'full';
export type SlotSize = number | readonly [number, number] | 'same';

/**
 * A track a row of controls sits in (a tab list, a toolbar): one shape for every track, so a theme
 * states each the same way and a component reads each through `control(…).track.style`. `"none"`
 * draws nothing for that part; the component sets no style for it.
 */
export interface TrackSpec {
  /** The fill; `{ surface: "inset" }` is the theme's well. */
  readonly face: ModeOrFlat<FaceExpr | 'none'>;
  /** The edge; `color: "none"` draws no edge. */
  readonly edge: EdgeSpec;
  readonly corner: SlotCorner;
  /** The surface whose shadow the track takes. */
  readonly shade: ShadeExpr;
}

export interface ControlsSpec {
  /** The controls' own faces: the filled primary control and the raised resting control. */
  readonly face: { readonly [F in ControlFaceRole]: ControlFaceSpec };
  readonly button: {
    readonly corner: {
      readonly sm: TieredOrFlat<SlotCorner>;
      readonly md: TieredOrFlat<SlotCorner>;
      readonly lg: TieredOrFlat<SlotCorner>;
    };
    /** The chosen control's face and ink (a segmented-control segment, a shown sidebar). */
    readonly pressed: {
      readonly face: ModeOrFlat<FaceExpr>;
      readonly ink: ColorExpr;
    };
    /**
     * A `tinted` toggle's wash while on: the fill and the edge it takes, as a colour and its alpha
     * share (`{ color, alpha }`), so the page shows through both.
     */
    readonly tinted: {
      readonly face: ModeOrFlat<FaceExpr>;
      readonly edge: ModeOrFlat<ColorExpr>;
    };
    /**
     * The secondary control. A colour is a flat fill with no edge and no shadow: `hover` and
     * `press` are the fill in those states, and `"none"` leaves them to `feedback`'s state layer.
     * `{ face: "raised" }` is the raised control face whole, with its edge and shadow; its states are
     * `feedback.hover.surface` and `feedback.press.surface`, so `hover` and `press` are `"none"`.
     */
    readonly secondary: {
      readonly face: ModeOrFlat<FaceExpr>;
      readonly hover: ModeOrFlat<ColorExpr | 'none'>;
      readonly press: ModeOrFlat<ColorExpr | 'none'>;
      /**
       * The fill while disabled in a theme that replaces a disabled face
       * (`feedback.disabled.replaceFace`); `"none"` takes `feedback.disabled.surface`'s fill.
       */
      readonly disabled: ModeOrFlat<ColorExpr | 'none'>;
    };
    /**
     * The outline control: always an edge, over a light fill or none. `face`, `hover` and `press`
     * are the fill in each state; `"none"` is no fill at rest, and `feedback`'s state layer for the
     * other two. A theme with a `face` states all three, or the state layer would replace the fill.
     */
    readonly outline: {
      readonly face: ModeOrFlat<ColorExpr | 'none'>;
      readonly edge: ModeOrFlat<ColorExpr>;
      readonly hover: ModeOrFlat<ColorExpr | 'none'>;
      readonly press: ModeOrFlat<ColorExpr | 'none'>;
      readonly shade: ShadeExpr;
    };
    readonly destructive: { readonly edge: ColorExpr | 'none' };
    readonly shade: ShadeExpr;
  };
  readonly badge: {
    readonly corner: SlotCorner;
    /**
     * A badge inside a field (a combobox's chosen values): its corner, its face (`"none"` is
     * bare) and its edge (`"none"` draws none).
     */
    readonly field: {
      readonly corner: SlotCorner;
      readonly face: ModeOrFlat<ColorExpr | 'none'>;
      readonly edge: ColorExpr | 'none';
    };
  };
  readonly field: {
    /**
     * How a picker's trigger rests: `field` is the field's own well; `button` is the standard
     * button's raised face and edge (`face.raised`), and a combobox shows the field's edge only
     * while its input has the keys.
     */
    readonly trigger: 'field' | 'button';
    /** The field's face at rest. */
    readonly face: ModeOrFlat<ColorExpr>;
    /** The `soft` variant's resting face; it draws no resting edge. */
    readonly soft: {
      readonly face: ModeOrFlat<ColorExpr>;
      /** The face under the pointer; omitted or `"none"` keeps the resting face. */
      readonly hover?: ModeOrFlat<ColorExpr | 'none'>;
    };
    /** The face and edge under the pointer; `"none"` keeps the resting one. */
    readonly hover: {
      readonly face: ModeOrFlat<ColorExpr | 'none'>;
      readonly edge: ModeOrFlat<ColorExpr | 'none'>;
    };
    /** The surface whose shadow a resting field takes; its fill is `face`, never the surface's. */
    readonly shade: ShadeExpr;
    /** Width is `metrics.stroke.control`; the sides and the bottom line state their colours. */
    readonly edge: Omit<EdgeSpec, 'width'> & {
      readonly sides: boolean;
      readonly bottom: ModeOrFlat<ColorExpr | 'none'>;
    };
    readonly focus: {
      readonly line: boolean;
      readonly width: number;
      /**
       * How the edge shows the keys, always in `primary-ink` (`destructive` while invalid):
       * `"edge"`, the edge and an outline two control strokes wide; `"ring"`, the theme's focus ring
       * (`feedback.focus`). A `line` field draws its bottom line instead.
       */
      readonly shape: 'edge' | 'ring';
      /** The face while the field has the keys; `"none"` keeps the resting one. */
      readonly face: ModeOrFlat<ColorExpr | 'none'>;
    };
  };
  readonly choice: {
    readonly size: TieredOrFlat<number>;
    readonly box: TieredOrFlat<number>;
    readonly corner: TieredOrFlat<SlotCorner>;
    /** A choice that is a cell of a grid (a calendar's day): its corner, at most half the cell, so `"full"` is a disc. */
    readonly cell: SlotCorner;
    /** The empty box's fill; a theme whose boxes rest in its well writes `{ surface: "inset" }`. */
    readonly face: ModeOrFlat<FaceExpr | 'none'>;
    readonly shade: ShadeExpr;
    readonly edge: EdgeSpec & {
      /** A disabled box's edge; omitted, it is the enabled one. `"none"` draws none. */
      readonly disabled?: ModeOrFlat<ColorExpr | 'none'>;
    };
    readonly checked: { readonly face: FaceExpr | 'none' };
    /** The checked radio's face, mirroring `checked`; `"none"` leaves the ring alone. */
    readonly radio: { readonly checked: { readonly face: FaceExpr | 'none' } };
  };
  /**
   * The ring a checked radio, a progress step and a slider thumb leave between their container and
   * one shared dot, at rest, under the pointer and while pressed. Each host draws the dot as
   * `container - 2 * inset`: a radio from `choice.box`, a progress step from `choice.size`, a
   * slider from `slider.thumb.size`. Shared by the controls that draw it, like `track` is shared
   * by slider and progress.
   */
  readonly dot: {
    /** The ring at rest, in points. */
    readonly inset: TieredOrFlat<number>;
    /** The ring under the pointer; omitted, it is `inset`. */
    readonly hover?: TieredOrFlat<number>;
    /** The ring while pressed; omitted, it is `inset`. */
    readonly pressed?: TieredOrFlat<number>;
    /**
     * A stroke inside the dot, in one color all round (WinUI's glyph elevation border). Omitted or
     * `"none"`, the dot has no stroke.
     */
    readonly edge?: EdgeSpec;
    /**
     * The slider thumb's inner dot; omitted, the thumb stays one disc. The radio's dot takes the
     * tab indicator's ink instead.
     */
    readonly color?: ModeOrFlat<ColorExpr>;
  };
  readonly switch: {
    readonly size: TieredOrFlat<readonly [number, number]>;
    /** The track's off fill; a theme whose off track is its well writes `{ surface: "inset" }`. */
    readonly trackOffFace: ModeOrFlat<FaceExpr>;
    readonly small: {
      readonly size: TieredOrFlat<readonly [number, number]>;
      readonly thumb: TieredOrFlat<SlotSize>;
    };
    /** One colour for both states; each state its own width. */
    readonly edge: Omit<EdgeSpec, 'width'> & {
      readonly off: TieredOrFlat<number>;
      readonly on: TieredOrFlat<number>;
    };
    readonly thumb: {
      readonly size: TieredOrFlat<SlotSize>;
      /** Retained numeric degenerate slot: Material grows thumb when checked; others use `"same"`. */
      readonly on: TieredOrFlat<SlotSize>;
      readonly press: TieredOrFlat<SlotSize>;
      /** The thumb under the pointer, grown about its centre; omitted, it is `size`. */
      readonly hover?: TieredOrFlat<SlotSize>;
      /**
       * The thumb's opacity while held, so a glass thumb turns clear as it lifts (Liquid Glass) and the
       * track shows through it; omitted, 1.
       */
      readonly pressOpacity?: number;
      readonly face: ModeOrFlat<FaceExpr>;
      readonly gradient?: ModeOrFlat<string | null>;
      readonly edge: ModeOrFlat<ColorExpr>;
      readonly shadow: ShadowExpr;
      /** The thumb's on-state face, edge and gradient; each omitted part is its off-state one. */
      readonly checked?: {
        readonly face?: ModeOrFlat<FaceExpr>;
        readonly edge?: ModeOrFlat<ColorExpr>;
        readonly gradient?: ModeOrFlat<string | null>;
      };
    };
  };
  readonly track: {
    /** The groove's unfilled fill; `{ surface: "inset" }` is a theme's inset well. */
    readonly face: ModeOrFlat<FaceExpr>;
    /** The surface whose shadow the groove rests in; `"none"` draws none. */
    readonly shade: ShadeExpr;
    readonly edge: EdgeSpec;
  };
  /**
   * The run a slider's range and a progress bar's fill draw, shared by both: the fill's gradient,
   * its edge and its inner highlight. `gradient: null` keeps the primary surface's fill; `"none"`
   * on the edge or highlight draws none.
   */
  readonly fill: {
    readonly gradient: ModeOrFlat<string | null>;
    readonly edge: ModeOrFlat<ColorExpr | 'none'>;
    readonly highlight: ModeOrFlat<ShadowExpr | 'none'>;
  };
  readonly slider: {
    /** The groove's thickness. */
    readonly height: TieredOrFlat<number>;
    readonly band: TieredOrFlat<number>;
    readonly thumb: {
      readonly size: TieredOrFlat<SlotSize>;
      readonly dragging: TieredOrFlat<SlotSize>;
      /** The thumb's opacity while dragged, as `switch.thumb.pressOpacity`; omitted, 1. */
      readonly draggingOpacity?: number;
      readonly face: ModeOrFlat<FaceExpr>;
      /** The thumb's face while dragged; omitted, `face`. */
      readonly draggingFace?: ModeOrFlat<FaceExpr>;
      readonly gradient?: ModeOrFlat<string | null>;
      readonly edge: ModeOrFlat<ColorExpr | 'none'>;
      readonly shadow: ShadowExpr;
    };
  };
  readonly progress: {
    readonly height: number;
    /** The bar inside a card's content (a toast's own bar): 4 points. */
    readonly thinHeight: number;
    /** How an indeterminate bar crosses the track: one bar (`single`) or a pair (`dual`). */
    readonly sweep: 'single' | 'dual';
  };
  /**
   * A scrollbar's thumb: thin under a pointer, thicker on touch. A theme states the two widths
   * rather than one, because an overlay scroller and a Fluent one differ in how visible the thumb
   * rests; `rounded-full` stays in the component.
   */
  readonly scrollbar: {
    readonly thickness: TieredOrFlat<number>;
  };
  /** A resize handle's grip; the handle's length is its own geometry. */
  readonly splitter: {
    readonly handleWidth: number;
  };
  /**
   * A plot's marks: the hover dot's size and the ring that cuts it out of its line, and the
   * legend's swatch. Values a chart family shares, not one plot's look.
   */
  readonly chart: {
    readonly mark: { readonly size: number; readonly ring: number };
    readonly legend: { readonly size: number; readonly corner: SlotCorner };
  };
  readonly spinner: {
    readonly trackOpacity: number;
    /** The spinner's drawn shape: a ring, one arc, or twelve fading petals. */
    readonly shape: 'ring' | 'arc' | 'petals';
  };
  readonly popup: {
    readonly corner: SlotCorner;
  };
  readonly list: {
    readonly item: {
      /** Transient keyboard or pointer highlight while the row is not chosen. A pointer wash that differs lives on `hover`. */
      readonly highlight: ModeOrFlat<ColorExpr>;
      /** Persistent selected row (a listbox, tree, table or pagination page). */
      readonly selected: ModeOrFlat<ColorExpr>;
      /** Selected row under the pointer, a step above `selected` so the state stays distinct. */
      readonly selectedHover: ModeOrFlat<ColorExpr>;
      /** Pointer-over row: in the built-in themes a state layer of `foreground`, a step below `selected`. */
      readonly hover: ModeOrFlat<ColorExpr>;
      readonly edge: ColorExpr | 'none';
      /** How a chosen row marks itself: a trailing check, or a leading 3×16 accent pill. */
      readonly selectedMark: 'check' | 'pill';
      /** A chosen row's title weight (shadcn's active sidebar item is a step heavier); omitted, the rows' own. */
      readonly selectedWeight?: TieredOrFlat<number>;
      /** A chosen row's native material where the platform draws one (`"system"`: macOS's selection backdrop replaces the selected fill on a list's and a tree's rows; a table's rows keep the fill). Omitted, every row keeps the fill. */
      readonly selectedMaterial?: 'system';
      /** A row's least height, alone (`title`) and with a second line (`detail`), per input tier. */
      readonly rowHeight: Tiered<{
        readonly title: number;
        readonly detail: number;
      }>;
    };
    /** Popup rows (Select, Combobox, Command, menus): the current row's wash and edge, the chosen one's. */
    readonly option: {
      /** The row the pointer or the keys are on, in every popup (Select, Combobox, Command, menus). A
       * popup's ground is often glass, so a neutral here is a translucent wash: an opaque one
       * vanishes on a panel of its own lightness. Solid `"primary"` puts the whole row, notes and
       * icons too, in `primary-foreground`. */
      readonly highlight: ModeOrFlat<ColorExpr>;
      /** The chosen option at rest, a step below `highlight`; its mark is `item.selectedMark`. */
      readonly selected: ModeOrFlat<ColorExpr>;
      readonly edge: ColorExpr | 'none';
    };
  };
  readonly tabs: {
    readonly track: TrackSpec;
    /** The selected tab's label weight (UISegmentedControl's selected title is semibold); omitted, the `label` weight. */
    readonly selectedWeight?: TieredOrFlat<number>;
    /** The selected tab's indicator: a face with its edge, shadow and glass, as a surface states them. */
    readonly indicator: SurfaceSpec;
  };
  /** The track a toolbar or a `ToggleGroup` sits in. */
  readonly toolbar: {
    readonly track: TrackSpec;
  };
  readonly well: { readonly edge: ColorExpr | 'none' };
}

export interface ContrastWaiver {
  readonly fg: string;
  readonly bg: string;
  readonly source: string;
}

export interface ThemeMeta {
  readonly overview?: string;
  readonly elevationNote?: string;
  readonly dos?: readonly string[];
  readonly donts?: readonly string[];
  readonly contrastWaivers?: readonly ContrastWaiver[];
  readonly scaleCitations?: Readonly<Record<string, string>>;
}

/** Where the theme's primary colour comes from: its own palette or the platform's system accent. */
export type AccentSource = 'theme' | 'system';

/** An accent the user chose: a source, or a colour every theme takes as its primary. */
export type AccentChoice = AccentSource | `#${string}`;

/** The window material a theme asks for, as `nsh.json`'s `window.backdrop` names it. */
export type WindowBackdrop = 'none' | 'window' | 'sidebar' | 'popover' | 'hud';

/** A theme's window material. */
export interface WindowSpec {
  readonly backdrop: WindowBackdrop;
  /**
   * `"system"`: on macOS a content column's header and a full-window viewer draw the system's own
   * material for that part. Omitted, they keep the page's fill and the opaque media ground.
   */
  readonly parts?: 'system';
  /** The content pane's own layer over the window material; omitted, the pane stays opaque. */
  readonly content?: WindowContentSpec;
}

/** The pane layer a theme draws over its window material, under the content. */
export interface WindowContentSpec {
  /** The pane's face: a thin fill over the window material. */
  readonly face: ModeOrFlat<ColorExpr>;
  /** The pane's top-left corner; omitted, it is square. */
  readonly corner?: SlotCorner;
  /** The pane's top and left edge; `"none"` draws none. */
  readonly edge?: ModeOrFlat<ColorExpr> | 'none';
}

export interface ThemeSpec {
  readonly id: string;
  readonly label: string;
  /** Primary colour source; omitted means its own palette (`"theme"`). */
  readonly accent?: AccentSource;
  readonly tokens: TokensSpec;
  readonly metrics: MetricsSpec;
  readonly elevation: Appearance<ElevationScale>;
  readonly surfaces: { readonly [R in SurfaceRole]: RoleSurfaceSpec<R> };
  readonly feedback: FeedbackSpec;
  readonly motion: MotionSpec;
  readonly controls: ControlsSpec;
  /** The window material this theme draws its chrome over. Omitted means no content effect. */
  readonly window?: WindowSpec;
  /** Overrides of existing materials by name; each field replaces whole. */
  readonly materials?: Partial<Record<MaterialName, MaterialOverride>>;
  readonly meta?: ThemeMeta;
}

/** Deep partial helper preserving atomic leaf unions/tuples while allowing sparse tiered/nested patches. */
export type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends { readonly pointer: infer P; readonly touch: infer Q }
    ? { readonly pointer?: DeepPartial<P>; readonly touch?: DeepPartial<Q> }
    : T extends
          | { readonly color: AnyColorKey; readonly alpha: number }
          | { readonly tint: 'primary' | ToneColorKey }
          | { readonly surface: SurfaceRole }
          | { readonly face: ControlFaceRole }
          | { readonly duration: number; readonly easing: string }
          | MotionSpringSpec
      ? T
      : T extends object
        ? { readonly [K in keyof T]?: DeepPartial<T[K]> }
        : T;

export interface ThemePatch extends Omit<
  DeepPartial<ThemeSpec>,
  'id' | 'label' | 'meta'
> {
  readonly id: string;
  readonly label: string;
  readonly extends: ThemeSpec;
  readonly materials?: Partial<Record<MaterialName, MaterialOverride>>;
  /**
   * L1 axes. Expanded after `extends` and before this patch's own L2 fields, which win.
   * Stripped from the resolved `ThemeSpec`.
   */
  readonly paradigm?: ThemeParadigm;
  /**
   * Continuous knobs (radius, control height, duration) derived from `extends` after `paradigm`
   * and before this patch's own L2 fields, which win. Stripped from the resolved `ThemeSpec`.
   */
  readonly seeds?: ThemeSeeds;
  readonly meta?: ThemeMeta;
}

/** NSH `theme.json` payload consumed by `setTheme` and Tailwind. */
export interface NshThemeFile {
  readonly name: string;
  readonly cssVars: {
    readonly theme: Record<string, string>;
    readonly light: Record<string, string>;
    readonly dark: Record<string, string>;
  };
}

/** One runtime-switchable theme (`selectTheme`). */
export interface AppTheme {
  readonly id: string;
  readonly label: string;
  /** Compiled `theme.json` for NSH `setTheme` (shared radii and fonts, plus 28 colors per appearance). */
  readonly theme: NshThemeFile;
  /** Resolved semantic spec (`tokens` + `metrics` + `elevation` + `surfaces` + `feedback` + `motion` + `controls`). */
  readonly spec: ThemeSpec;
}

const CORE_KEYS: readonly CoreColorKey[] = [
  'background',
  'card',
  'popover',
  'muted',
  'foreground',
  'muted-foreground',
  'primary',
  'primary-foreground',
  'primary-ink',
  'secondary',
  'accent',
  'border',
  'line',
  'input',
  'ring',
  'info',
  'success',
  'warning',
  'destructive',
];

const PAIRED_FOREGROUNDS: readonly PairedForegroundKey[] = [
  'card-foreground',
  'popover-foreground',
  'secondary-foreground',
  'accent-foreground',
];

const CHART_KEYS: readonly ChartColorKey[] = [
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
];

/** The chart ramp: `primary` leads, then the four status inks. */
const CHART_RAMP: readonly CoreColorKey[] = [
  'primary',
  'info',
  'success',
  'warning',
  'destructive',
];

/** Whether a palette entry is written as a relative colour (or tries to reference a token). */
function isRelativePaletteValue(value: string): boolean {
  return /^oklch\(\s*from\b/i.test(value.trim()) || value.includes('{');
}

/**
 * A palette may derive entries from its own `primary` with `oklch(from {primary} <L> <C> <H>)`.
 * `primary` itself is the one seed and stays plain: no chains, cycles or other token references.
 */
function validatePalette(palette: CorePalette, where: string): void {
  const primary = palette.primary;
  if (isRelativePaletteValue(primary)) {
    throw new Error(
      `${where}: palette.primary must be a plain colour, not a relative colour`,
    );
  }
  let usesRelative = false;
  for (const [key, value] of Object.entries(palette) as [
    keyof CorePalette,
    string | undefined,
  ][]) {
    if (
      key === 'primary' ||
      typeof value !== 'string' ||
      !isRelativePaletteValue(value)
    )
      continue;
    usesRelative = true;
    const parsed = parseRelativeOklch(value);
    if (!parsed) {
      throw new Error(
        `${where}: palette.${key} is not a valid relative colour; expected oklch(from {primary} <L> <C> <H>)`,
      );
    }
    if (parsed.token !== 'primary') {
      throw new Error(
        `${where}: palette.${key} references {${parsed.token}}; a palette entry may only reference {primary}`,
      );
    }
  }
  if (usesRelative && parseOklchValue(primary) === undefined) {
    throw new Error(
      `${where}: palette.primary "${primary}" must be a parseable colour to resolve relative entries`,
    );
  }
}

/**
 * Resolve a palette's relative entries against its own `primary`. Palette sources keep their
 * expressions so a changed `primary` (system accent or patch) re-tints them without extra code;
 * every consumer that reads palette colours resolves them through here.
 */
export function resolvePalette(palette: CorePalette): CorePalette {
  validatePalette(palette, 'palette');
  const base = parseOklchValue(palette.primary);
  let out: Record<string, string | undefined> | undefined;
  for (const [key, value] of Object.entries(palette) as [
    keyof CorePalette,
    string | undefined,
  ][]) {
    if (typeof value !== 'string' || !isRelativePaletteValue(value)) continue;
    const parsed = parseRelativeOklch(value);
    if (!parsed || !base) continue;
    out ??= { ...palette };
    out[key] = evaluateRelativeOklch(parsed, base);
  }
  return (out ?? palette) as CorePalette;
}

function compilePalette(palette: CorePalette): Record<string, string> {
  const resolved = resolvePalette(palette);
  const out: Record<string, string> = {};
  for (const key of CORE_KEYS) {
    if (key === 'primary-ink') continue;
    out[key] = resolved[key];
  }
  out['primary-ink'] = resolved['primary-ink'] ?? 'var(--primary)';
  for (const key of PAIRED_FOREGROUNDS) {
    out[key] = resolved[key] ?? 'var(--foreground)';
  }
  CHART_KEYS.forEach((key, index) => {
    out[key] = `var(--${CHART_RAMP[index]})`;
  });
  return out;
}

/** Compile a `ThemeSpec`'s `tokens` into the NSH `theme.json` structure. */
export function compileNshTheme(spec: ThemeSpec): NshThemeFile {
  const { font, radius, fixed, light, dark } = spec.tokens;
  const themeVars: Record<string, string> = {
    'font-sans': font?.sans ?? 'system-ui',
    'font-mono': font?.mono ?? 'monospace',
    radius: `${radius.control}px`,
    'radius-md': `${radius.control}px`,
    'radius-lg': `${radius.container}px`,
    'radius-xl': `${radius.modal}px`,
    scrim: fixed.scrim,
  };
  return {
    name: spec.label,
    cssVars: {
      theme: themeVars,
      light: compilePalette(light),
      dark: compilePalette(dark),
    },
  };
}

export const SHARED_TYPE_SCALE: Record<
  TypeRole,
  { readonly fontSize: Tiered<number>; readonly lineHeight: Tiered<number> }
> = {
  micro: {
    fontSize: { pointer: 10, touch: 10.5 },
    lineHeight: { pointer: 14, touch: 14 },
  },
  caption: {
    fontSize: { pointer: 11, touch: 12 },
    lineHeight: { pointer: 16, touch: 16 },
  },
  detail: {
    fontSize: { pointer: 12, touch: 13 },
    lineHeight: { pointer: 16, touch: 20 },
  },
  body: {
    fontSize: { pointer: 13, touch: 15 },
    lineHeight: { pointer: 20, touch: 20 },
  },
  label: {
    fontSize: { pointer: 14, touch: 15 },
    lineHeight: { pointer: 20, touch: 20 },
  },
  title: {
    fontSize: { pointer: 16, touch: 16 },
    lineHeight: { pointer: 24, touch: 24 },
  },
  headline: {
    fontSize: { pointer: 20, touch: 22 },
    lineHeight: { pointer: 28, touch: 28 },
  },
  display: {
    fontSize: { pointer: 26, touch: 28 },
    lineHeight: { pointer: 32, touch: 36 },
  },
};

export const EASING_BEZIERS: Record<
  EasingName,
  readonly [number, number, number, number]
> = {
  linear: [0, 0, 1, 1],
  'out-cubic': [0.333333, 1, 0.666667, 1],
  'in-cubic': [0.333333, 0, 0.666667, 0],
  'in-out-cubic': [0.65, 0, 0.35, 1],
  standard: [0.2, 0, 0, 1],
  'soft-settle': [0.22, 1, 0.36, 1],
  'emphasized-decelerate': [0.05, 0.7, 0.1, 1],
  'emphasized-accelerate': [0.3, 0, 0.8, 0.15],
  decelerate: [0, 0, 0, 1],
  accelerate: [1, 0, 1, 1],
  'point-to-point': [0.55, 0.55, 0, 1],
};

/** Merge a paradigm's sparse L2 fields onto a base spec. Identity and `meta` stay put. */
function withParadigm(base: ThemeSpec, patch: ParadigmPatch): ThemeSpec {
  return {
    ...base,
    tokens: mergeTokens(base.tokens, patch.tokens),
    metrics: mergeSpec(base.metrics, patch.metrics),
    elevation: mergeSpec(base.elevation, patch.elevation),
    surfaces: mergeSpec(base.surfaces, patch.surfaces),
    feedback: mergeSpec(base.feedback, patch.feedback),
    motion: mergeSpec(base.motion, patch.motion),
    controls: mergeSpec(base.controls, patch.controls),
  };
}

/**
 * Merge a sparse token patch onto its parent. For each appearance whose palette the patch states
 * (`light` or `dark`), inherited derived foregrounds the patch does not declare are cleared so
 * they fall back to the new palette; the other appearance is untouched. `tints` are not inherited
 * when a palette is stated, because they are computed for it and have to be stated with it; a
 * patch that states no palette keeps the parent's `tints`.
 */
function mergeTokens(
  base: TokensSpec,
  patch: ThemePatch['tokens'],
): TokensSpec {
  const merged = mergeSpec(base, patch);
  if (!patch?.light && !patch?.dark) return merged;
  const clearUndeclaredInk = (
    basePalette: CorePalette,
    patchPalette?: DeepPartial<CorePalette>,
  ) => {
    if (!patchPalette) return basePalette;
    const out: Record<string, unknown> = { ...basePalette };
    for (const key of ['primary-ink', ...PAIRED_FOREGROUNDS] as const) {
      if (patchPalette[key] === undefined) delete out[key];
    }
    return out as unknown as CorePalette;
  };
  return {
    ...merged,
    light: clearUndeclaredInk(merged.light, patch.light),
    dark: clearUndeclaredInk(merged.dark, patch.dark),
    tints: patch.tints,
  };
}

/** The fields a theme may override on a material (`MaterialFields`). */
const MATERIAL_OVERRIDE_FIELDS = new Set([
  'glass',
  'ios',
  'macos',
  'blur',
  'saturate',
  'opacity',
  'tint',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A spec names only materials the table defines, and overrides only their known fields. */
function validateMaterialReferences(spec: ThemeSpec): void {
  for (const [name, override] of Object.entries(spec.materials ?? {})) {
    if (!hasMaterial(name)) {
      throw new Error(`theme(${spec.id}): unknown material "${name}"`);
    }
    for (const key of Object.keys(override)) {
      if (!MATERIAL_OVERRIDE_FIELDS.has(key)) {
        throw new Error(
          `theme(${spec.id}): material "${name}" has unknown field "${key}"`,
        );
      }
    }
    if (override.ios !== undefined && typeof override.ios !== 'string') {
      throw new Error(
        `theme(${spec.id}): material "${name}" ios needs a material name`,
      );
    }
    if (override.blur !== undefined && typeof override.blur !== 'number') {
      throw new Error(
        `theme(${spec.id}): material "${name}" blur needs a number`,
      );
    }
    if (
      override.saturate !== undefined &&
      typeof override.saturate !== 'number'
    ) {
      throw new Error(
        `theme(${spec.id}): material "${name}" saturate needs a number`,
      );
    }
    if (override.opacity !== undefined) {
      const opacity = override.opacity;
      if (
        !isRecord(opacity) ||
        typeof opacity.light !== 'number' ||
        typeof opacity.dark !== 'number'
      ) {
        throw new Error(
          `theme(${spec.id}): material "${name}" opacity needs light and dark`,
        );
      }
    }
  }
  for (const role of Object.keys(spec.surfaces) as SurfaceRole[]) {
    const material = spec.surfaces[role]?.material;
    if (material !== undefined && material !== null && !hasMaterial(material)) {
      throw new Error(
        `theme(${spec.id}): surface "${role}" uses unknown material "${material}"`,
      );
    }
  }
}

/** Merge theme material overrides: each material's fields merge through `mergeMaterial`. */
function mergeMaterialOverrides(
  base: Partial<Record<MaterialName, MaterialOverride>>,
  patch: Partial<Record<MaterialName, MaterialOverride>> | undefined,
): Partial<Record<MaterialName, MaterialOverride>> {
  const out: Record<string, MaterialOverride> = { ...base };
  for (const [name, override] of Object.entries(patch ?? {})) {
    const previous = out[name];
    out[name] =
      previous === undefined ? override : mergeMaterial(previous, override);
  }
  return out as Partial<Record<MaterialName, MaterialOverride>>;
}

/** Source patch of each theme built with `extends`, for tooling (`themePatch`). */
const patches = new WeakMap<AppTheme, ThemePatch>();

/**
 * Create a complete `ThemeSpec` and runtime `AppTheme` from either a full `ThemeSpec` or a sparse
 * patch extending another theme. For a patch the merge order is the extended theme, then
 * `expandParadigm` when `paradigm` is set, then the `seeds` derivation, then the patch's own L2
 * fields. Omitting both keeps the previous merge.
 */
export function defineTheme(input: ThemeSpec | ThemePatch): AppTheme {
  let spec: ThemeSpec;
  if ('extends' in input) {
    const base = patchBase(input);
    const materials = mergeMaterialOverrides(
      base.materials ?? {},
      input.materials,
    );
    const window = mergeSpec(base.window, input.window);
    spec = {
      id: input.id,
      label: input.label,
      // An app that states its own primary has chosen its colour: it stops following the system
      // accent unless it asks for it again.
      accent:
        input.accent ??
        (input.tokens?.light?.primary !== undefined ||
        input.tokens?.dark?.primary !== undefined
          ? 'theme'
          : base.accent),
      tokens: mergeTokens(base.tokens, input.tokens),
      metrics: mergeSpec(base.metrics, input.metrics),
      elevation: mergeSpec(base.elevation, input.elevation),
      surfaces: mergeSpec(base.surfaces, input.surfaces),
      feedback: mergeSpec(base.feedback, input.feedback),
      motion: mergeSpec(base.motion, input.motion),
      controls: mergeSpec(base.controls, input.controls),
      ...(window !== undefined ? { window } : {}),
      ...(Object.keys(materials).length > 0 ? { materials } : {}),
      meta: input.meta,
    };
  } else {
    spec = input;
  }
  validateMaterialReferences(spec);
  validatePalette(spec.tokens.light, `theme(${spec.id}): tokens.light`);
  validatePalette(spec.tokens.dark, `theme(${spec.id}): tokens.dark`);
  const theme: AppTheme = {
    id: spec.id,
    label: spec.label,
    theme: compileNshTheme(spec),
    spec,
  };
  if ('extends' in input) patches.set(theme, input);
  return theme;
}

/** The sparse patch a theme was built from, or `undefined` for a full spec (`nsh-gallery`). */
export function themePatch(theme: AppTheme): ThemePatch | undefined {
  return patches.get(theme);
}

/** What a theme's patch overrides: its parent spec after paradigm expansion and seeds. */
export function inheritedSpec(theme: AppTheme): ThemeSpec | undefined {
  const patch = patches.get(theme);
  return patch === undefined ? undefined : patchBase(patch);
}

/** The spec a patch starts from: `extends`, expanded by `paradigm`, then adjusted by `seeds`. */
function patchBase(patch: ThemePatch): ThemeSpec {
  const expanded = patch.paradigm
    ? withParadigm(patch.extends, expandParadigm(patch.paradigm))
    : patch.extends;
  return applySeeds(expanded, patch.seeds);
}
