import { base } from '../lib/ui/base';
import { GLASS_EDGE } from '../lib/ui/materials';
/**
 * Windows 11 WinUI 3 as a sparse Theme v7 override over `base` (`docs/theme.md`).
 */
import { defineTheme } from '../lib/ui/schema';

/** WinUI's top specular sheen, per appearance. */
const sheen = {
  light: [{ y: 1, blur: 0, color: 'oklch(1 0 0 / 0.6)' }],
  dark: [{ y: 1, blur: 0, color: 'oklch(1 0 0 / 0.09)' }],
} as const;

/** WinUI's `ControlFillColorDefault`, as an opaque face over the page. */
const controlFill = {
  light: 'oklch(1 0 0)',
  dark: 'oklch(0.301 0 0)',
} as const;
/**
 * SubtleFillColorSecondary (`Common_themeresources_any.xaml`): light `#09000000`
 * (9/255 ≈ 0.035), dark `#0FFFFFFF` (15/255, the same 0.059 rounding as the flyout stroke).
 */
const subtleFill = {
  light: 'oklch(0 0 0 / 0.035)',
  dark: 'oklch(1 0 0 / 0.059)',
} as const;

export const winui = defineTheme({
  id: 'winui',
  label: 'WinUI 3',
  extends: base,
  tokens: {
    radius: { control: 4, container: 8, modal: 8, curve: 'circular' },
    fixed: { scrim: 'oklch(0 0 0 / 0.302)' },
    light: {
      background: 'oklch(0.96415 0 0)',
      card: 'oklch(0.98809 0 0)',
      popover: 'oklch(0.98212 0 0)',
      muted: 'oklch(0.94912 0 0)',
      foreground: 'oklch(0.21779 0 0)',
      'muted-foreground': 'oklch(0.47478 0 0)',
      // WinUI's AccentTextFillColorPrimary is AccentDark2 (`#003E92`): a link/accent ink on light.
      // Accent colours: https://github.com/microsoft/microsoft-ui-xaml/blob/main/controls/dev/CommonStyles/Common_themeresources_any.xaml
      // Hex values: the SystemAccentColor ramp of the default Windows accent `#0078D4`.
      primary: 'oklch(0.49147 0.15959 254.594)',
      'primary-foreground': 'oklch(1 0 0)',
      'primary-ink': 'oklch(0.38687 0.14996 259)',
      secondary: 'oklch(0.98809 0 0)',
      accent: 'oklch(0.93705 0 0)',
      border: 'oklch(0.92191 0 0)',
      line: 'oklch(0.89 0 0)',
      input: 'oklch(0.62006 0 0)',
      ring: 'oklch(0.21779 0 0)',
      info: 'oklch(0.49147 0.15959 254.594)',
      success: 'oklch(0.50725 0.16489 142.658)',
      warning: 'oklch(0.53885 0.12069 65.216)',
      destructive: 'oklch(0.53615 0.19119 30.071)',
    },
    dark: {
      background: 'oklch(0.24353 0 0)',
      card: 'oklch(0.28908 0 0)',
      popover: 'oklch(0.29313 0 0)',
      muted: 'oklch(0.22645 0 0)',
      foreground: 'oklch(1 0 0)',
      'muted-foreground': 'oklch(0.84522 0 0)',
      // WinUI's AccentTextFillColorPrimary is AccentLight3 (`#99EBFF`): a link/accent ink on dark.
      // Accent colours: https://github.com/microsoft/microsoft-ui-xaml/blob/main/controls/dev/CommonStyles/Common_themeresources_any.xaml
      // Hex values: the SystemAccentColor ramp of the default Windows accent `#0078D4`.
      primary: 'oklch(0.80403 0.12199 230.822)',
      'primary-foreground': 'oklch(0 0 0)',
      'primary-ink': 'oklch(0.8943 0.08425 214.859)',
      secondary: 'oklch(0.29716 0 0)',
      accent: 'oklch(0.31714 0 0)',
      border: 'oklch(0.30919 0 0)',
      line: 'oklch(0.36 0 0)',
      input: 'oklch(0.68622 0 0)',
      ring: 'oklch(1 0 0)',
      info: 'oklch(0.80403 0.12199 230.822)',
      success: 'oklch(0.75934 0.17155 141.348)',
      warning: 'oklch(0.90397 0.18827 100.526)',
      destructive: 'oklch(0.79111 0.12251 13.299)',
    },
    tints: {
      light: {
        primary: 'oklch(0.91469 0.01564 247.999)',
        info: 'oklch(0.9521 0.01859 242.967)',
        warning: 'oklch(0.96621 0.05066 93.747)',
        destructive: 'oklch(0.9462 0.02418 11.286)',
        success: 'oklch(0.94958 0.04104 143.026)',
      },
      dark: {
        primary: 'oklch(0.30508 0.01746 227.257)',
        info: 'oklch(0.30996 0.04454 249.438)',
        warning: 'oklch(0.33731 0.04713 83.238)',
        destructive: 'oklch(0.30954 0.04407 22.054)',
        success: 'oklch(0.34726 0.05298 114.732)',
      },
    },
  },
  metrics: {
    height: {
      pointer: { md: 32, lg: 40 },
    },
    density: { pointer: { gap: 8 }, touch: { pad: 16 } },
    item: { pointer: { pad: 11 }, touch: { pad: 12 } },
    control: { pointer: { padding: 6 }, touch: { gap: 12 } },
    typography: {
      label: { fontWeight: 400 },
    },
  },
  elevation: {
    light: {
      sm: null,
      md: '0 0 2px oklch(0 0 0 / 0.12), 0 4px 8px oklch(0 0 0 / 0.14)',
      lg: '0 0 8px oklch(0 0 0 / 0.12), 0 16px 32px oklch(0 0 0 / 0.14)',
      xl: '0 0 8px oklch(0 0 0 / 0.12), 0 64px 128px oklch(0 0 0 / 0.14)',
      inset: null,
      edgeSurface: null,
      edgeAccent: null,
    },
    dark: {
      sm: null,
      md: '0 0 2px oklch(0 0 0 / 0.24), 0 4px 8px oklch(0 0 0 / 0.28)',
      lg: '0 0 8px oklch(0 0 0 / 0.4), 0 16px 32px oklch(0 0 0 / 0.48)',
      xl: '0 0 8px oklch(0 0 0 / 0.4), 0 64px 128px oklch(0 0 0 / 0.48)',
      inset: null,
      edgeSurface: null,
      edgeAccent: null,
    },
  },
  surfaces: {
    card: {
      shadow: null,
      light: { border: 'oklch(0 0 0 / 0.059)' },
      dark: { border: 'oklch(0 0 0 / 0.102)' },
    },
    chrome: {
      glass: { level: 'regular' },
      light: {
        background: 'oklch(0.93911 0 0)',
        border: GLASS_EDGE.light,
        sheen: sheen.light,
      },
      dark: {
        background: 'oklch(0.2178 0 0)',
        border: GLASS_EDGE.dark,
        sheen: sheen.dark,
      },
    },
    inset: {
      shadow: null,
      light: {
        background: 'oklch(0.94611 0 0)',
        border: 'oklch(0 0 0 / 0.059)',
        borderBottom: 'oklch(0 0 0 / 0.447)',
      },
      dark: {
        background: 'oklch(0.23075 0 0)',
        border: 'oklch(1 0 0 / 0.071)',
        borderBottom: 'oklch(1 0 0 / 0.545)',
      },
    },
    raised: {
      shadow: null,
      light: {
        border: 'oklch(0 0 0 / 0.059)',
        borderBottom: 'oklch(0 0 0 / 0.161)',
      },
      dark: {
        border: 'oklch(1 0 0 / 0.071)',
        borderTop: 'oklch(1 0 0 / 0.094)',
      },
    },
    // Flyouts, dialogs and tooltips: one stroke (`SurfaceStrokeColorFlyoutBrush`), no top sheen.
    overlay: {
      glass: { level: 'regular' },
      light: { border: GLASS_EDGE.light },
      dark: { border: GLASS_EDGE.dark },
    },
    modal: {
      glass: { level: 'thick' },
      light: { background: 'background', border: GLASS_EDGE.light },
      dark: { background: 'background', border: GLASS_EDGE.dark },
    },
    hint: {
      glass: { level: 'regular' },
      shadow: 'md',
      light: { background: 'popover', border: GLASS_EDGE.light },
      dark: { background: 'popover', border: GLASS_EDGE.dark },
    },
    glass: {
      shadow: null,
      light: {
        background: 'popover',
        border: GLASS_EDGE.light,
        sheen: sheen.light,
      },
      dark: {
        background: 'popover',
        border: GLASS_EDGE.dark,
        sheen: sheen.dark,
      },
    },
    primary: {
      shadow: null,
      light: {
        gradient: null,
        border: 'oklch(0.52768 0.14982 252.341)',
        borderBottom: 'oklch(0.34485 0.10621 252.962)',
      },
      dark: {
        gradient: null,
        border: 'oklch(0.81732 0.11439 230)',
        borderBottom: 'oklch(0.7208 0.10826 230.667)',
      },
    },
  },
  feedback: {
    hover: {
      fill: { light: 'oklch(0.97315 0 0)', dark: 'oklch(0.31714 0 0)' },
      surface: {
        shadow: null,
        light: {
          background: 'oklch(0.98211 0 0 / 0.502)',
          border: 'oklch(0 0 0 / 0.059)',
          borderBottom: 'oklch(0 0 0 / 0.161)',
        },
        dark: {
          background: 'oklch(1 0 0 / 0.082)',
          border: 'oklch(1 0 0 / 0.071)',
          borderTop: 'oklch(1 0 0 / 0.094)',
        },
      },
    },
    press: {
      scale: 1,
      surface: {
        foreground: 'muted-foreground',
        shadow: null,
        light: {
          background: 'oklch(0.98211 0 0 / 0.302)',
          border: 'oklch(0 0 0 / 0.059)',
        },
        dark: {
          background: 'oklch(1 0 0 / 0.031)',
          border: 'oklch(1 0 0 / 0.071)',
        },
      },
      primary: {
        opacity: 1,
        background: {
          light: 'oklch(0.5773 0.13223 250.006)',
          dark: 'oklch(0.70029 0.10192 230.522)',
        },
        foreground: {
          light: 'oklch(0.87245 0.03754 247.003)',
          dark: 'oklch(0.42706 0.05878 229.834)',
        },
      },
    },
    focus: {
      style: 'double',
      width: 2,
      innerColor: { light: 'oklch(1 0 0)', dark: 'oklch(0.14479 0 0)' },
    },
    disabled: {
      contentOpacity: 0.36,
      replaceFace: true,
      surface: {
        shadow: null,
        light: {
          background: 'oklch(0.97015 0 0)',
          foreground: 'oklch(0.68949 0 0)',
          border: 'oklch(0 0 0 / 0.059)',
        },
        dark: {
          background: 'oklch(0.28502 0 0)',
          foreground: 'oklch(0.54863 0 0)',
          border: 'oklch(1 0 0 / 0.071)',
        },
      },
    },
    passive: { pressedOpacity: 1 },
  },
  motion: {
    state: { duration: 83, easing: 'decelerate' },
    fast: { duration: 167, easing: 'point-to-point' },
    default: { duration: 250, easing: 'decelerate' },
    slow: { duration: 333, easing: 'decelerate' },
    // zeta = damping / (2 * sqrt(stiffness * mass)) stays at or above 1: no overshoot.
    spring: { stiffness: 500, damping: 46 },
    springs: {
      snappy: { stiffness: 650, damping: 52 },
      smooth: { stiffness: 420, damping: 42 },
      bouncy: { stiffness: 360, damping: 40 },
    },
    presets: {
      popoverEnter: { fromScale: 0.98, fromY: -6, spring: 'smooth' },
      dialogEnter: { fromScale: 1.05, spring: 'bouncy' },
      indicatorGlide: { spring: 'snappy' },
      reveal: { spring: 'smooth' },
      themeSwitch: { duration: 167 },
    },
  },
  controls: {
    button: {
      // A checked ToggleButton / AppBarToggleButton is AccentFillColorDefault with TextOnAccentFillColorPrimary.
      pressed: { face: 'primary', ink: 'primary-foreground' },
      secondary: { face: controlFill, edge: { surface: 'raised' } },
      outline: { face: controlFill, edge: { surface: 'raised' } },
      destructive: { edge: 'none' },
    },
    field: {
      trigger: 'button',
      // TextBox: ControlFillColorDefault, Secondary under the pointer, InputActive with the keys.
      face: controlFill,
      // TextBox draws no inner shadow.
      shade: 'none',
      hover: {
        face: {
          light: 'oklch(0.98211 0 0 / 0.502)',
          dark: 'oklch(1 0 0 / 0.082)',
        },
        edge: 'muted-foreground',
      },
      edge: { color: 'line' },
      focus: {
        line: true,
        width: 2,
        face: { light: 'oklch(1 0 0)', dark: 'oklch(0.285 0 0)' },
      },
    },
    choice: {
      size: { pointer: 20, touch: 24 },
      box: { pointer: 20, touch: 24 },
      corner: { pointer: 4, touch: 6 },
      cell: 'full',
      face: { surface: 'inset' },
      shade: 'none',
      edge: { color: 'input', disabled: 'input' },
      checked: { face: 'primary' },
      radio: { checked: { face: 'primary' } },
    },
    // RadioButton_themeresources.xaml: a 20 / 24 ring leaves its CheckGlyph 12 / 14 / 10 inside a
    // 4 / 3 / 5 ring (5 / 4 / 6 on a touch screen); the Slider thumb's 20 / 26 disc leaves the same
    // ring round a 12 / 14 / 10 dot (16 / 18 / 14 on a touch screen). CircleElevationBorderBrush
    // strokes the dot 1px inside one color all round, the ControlStrokeColorDefault the slider's
    // thumb edge takes.
    dot: {
      inset: { pointer: 4, touch: 5 },
      hover: { pointer: 3, touch: 4 },
      pressed: { pointer: 5, touch: 6 },
      edge: {
        width: 1,
        color: { light: 'oklch(0 0 0 / 0.059)', dark: 'oklch(1 0 0 / 0.071)' },
      },
      color: 'primary',
    },
    switch: {
      size: { pointer: [40, 20], touch: [44, 22] },
      small: {
        size: { pointer: [32, 16], touch: [36, 18] },
        thumb: { pointer: 10, touch: 12 },
      },
      edge: { on: 0, color: 'input' },
      thumb: {
        size: { pointer: 12, touch: 14 },
        // `ToggleSwitch_themeresources.xaml`: the thumb is 12, 14 under the pointer, 17 × 14 pressed.
        hover: { pointer: 14, touch: 16 },
        press: { pointer: [17, 14], touch: [20, 16] },
        face: { light: 'muted-foreground', dark: 'muted-foreground' },
        gradient: null,
        edge: 'transparent',
        shadow: null,
        checked: { face: 'primary-foreground', edge: 'transparent' },
      },
    },
    track: {
      face: 'input',
      shade: 'none',
      edge: { color: 'none' },
    },
    fill: { gradient: null, edge: 'none', highlight: 'none' },
    slider: {
      height: { pointer: 4, touch: 6 },
      band: { pointer: 32, touch: 36 },
      thumb: {
        // `Slider_themeresources.xaml`: the thumb's slot is 18, but its Border has Margin -2, so the
        // disc drawn is 22 with its 1px edge inside. Ours is 20 with the 1-point edge outside it:
        // 22 all told, a 1 + 4 ring around the 12 dot as WinUI's. It stays put while pointer-over
        // and pressed change the inner dot (12 / 14 / 10).
        size: { pointer: 20, touch: 26 },
        dragging: 'same',
        // ControlSolidFillColorDefault: light #FFFFFF, dark #454545.
        face: { dark: 'oklch(0.39042 0 0)' },
        gradient: null,
        // The raised control's bevel, the same edge a WinUI button uses for ControlElevationBorder.
        edge: { light: 'oklch(0 0 0 / 0.059)', dark: 'oklch(1 0 0 / 0.071)' },
        shadow: null,
      },
    },
    progress: {
      height: 3,
    },
    spinner: { trackOpacity: 0 },
    list: {
      item: {
        // WinUI's ListViewItemBackgroundSelected is SubtleFillColorSecondary (`subtleFill`).
        // Its 3px accent selection pill is a separate presenter visual, not this fill slot (left
        // undone). The transient highlight uses a stepped neutral state layer so it differs from
        // the selected fill; pointer-over keeps the same subtle fill as WinUI's list item.
        // https://github.com/microsoft/microsoft-ui-xaml/blob/main/controls/dev/CommonStyles/Common_themeresources_any.xaml
        highlight: { color: 'foreground', alpha: 0.08 },
        selected: subtleFill,
        hover: subtleFill,
        edge: 'none',
      },
      option: { highlight: { color: 'foreground', alpha: 0.08 }, edge: 'none' },
    },
    tabs: {
      // WinUI's strip keeps the base's well face and its inset shade: only the gallery's strip
      // went flat.
      track: {
        face: { surface: 'inset' },
        edge: { color: 'line' },
        corner: 'control',
        shade: 'inset',
      },
      indicator: {
        shadow: null,
        light: { border: 'transparent' },
        dark: { background: 'card', border: 'transparent' },
      },
    },
  },
  meta: {
    overview:
      "Windows 11 WinUI 3: crisp 4px control corners, bevel elevation strokes, glass on the chrome, reading panels and glass layer with WinUI's own sheen, double focus rings, and critically damped motion (83/167/250/333 ms, zeta >= 1, no press spring).",
    elevationNote:
      "WinUI 3 soft ambient elevation (`md`, `lg`, `xl`) and beveled 1px strokes on raised controls. Glass roles (`chrome`, `overlay`, `modal`, `hint`, `glass`) keep opaque role fills; `chrome` and `glass` carry WinUI's own sheen, flyouts, dialogs and tooltips one stroke (highlight `oklch(1 0 0 / 0.6)` light, `oklch(1 0 0 / 0.09)` dark); the runtime resolves native or CSS glass by platform and host; the window's Mica is the app shell's separate backdrop. Motion uses critically damped snappy, smooth, and bouncy springs; press stays a color change.",
    dos: [
      'Use `focus.style: "double"` (2px outer ring + 1px inner separator) and WinUI decelerate motion.',
    ],
    donts: [
      "Do not substitute continuous squircle corners for WinUI 3's circular corners.",
    ],
    contrastWaivers: [
      {
        fg: 'field.edge',
        bg: 'card',
        source:
          'WinUI ControlStrokeColorDefault / TextControlBorderBrush: a 1px stroke; the field fill does not separate from a card, so the stroke stays below 3:1',
      },
      {
        fg: 'feedback.press.primary.foreground',
        bg: 'feedback.press.primary.background',
        source:
          'WinUI TextOnAccentFillColorSecondary on AccentFillColorTertiary while pressed',
      },
    ],
    scaleCitations: {
      'metrics.control.pointer.padding':
        'WinUI 3 button padding 6px (`Button_themeresources.xaml`)',
      'metrics.item.pointer.pad':
        'WinUI 3 menu row padding 11px (`MenuFlyoutItemThemePadding`)',
    },
  },
});

export default winui;
