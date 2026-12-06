import { base } from '../lib/ui/base';
/**
 * Material 3 Expressive (`material-web` v34.0.21 / Compose Material 3 1.5.0) as a sparse Theme v5
 * override over `base` (`docs/theme.md`).
 */
import { defineTheme } from '../lib/ui/schema';

/**
 * One elevation scale for both appearances: Material's state layers carry light and dark, so its
 * shadows do not change between them. Level 1 is the same shadow at `sm` and `md`.
 */
const level1 =
  '0 1px 2px oklch(0 0 0 / 0.3), 0 1px 3px 1px oklch(0 0 0 / 0.15)';
const elevation = {
  sm: level1,
  md: level1,
  lg: '0 1px 2px oklch(0 0 0 / 0.3), 0 2px 6px 2px oklch(0 0 0 / 0.15)',
  xl: '0 1px 3px oklch(0 0 0 / 0.3), 0 4px 8px 3px oklch(0 0 0 / 0.15)',
  inset: null,
  edgeSurface: null,
  edgeAccent: null,
} as const;

export const material = defineTheme({
  id: 'material',
  label: 'Material',
  extends: base,
  tokens: {
    radius: { control: 4, modal: 28, curve: 'circular' },
    fixed: { scrim: 'oklch(0 0 0 / 0.32)' },
    light: {
      background: 'oklch(0.98379 0.01284 321.894)',
      card: 'oklch(0.96728 0.01181 313.217)',
      popover: 'oklch(0.95363 0.01471 312.243)',
      muted: 'oklch(0.91401 0.01366 314.754)',
      surface: 'oklch(0.96728 0.01181 313.217)',
      foreground: 'oklch(0.22652 0.00999 303.714)',
      'muted-foreground': 'oklch(0.39805 0.01736 303.721)',
      faint: 'oklch(0.56675 0.01627 308.142)',
      primary: 'oklch(0.49552 0.13046 293.709)',
      'primary-foreground': 'oklch(1 0 0)',
      secondary: 'oklch(0.91633 0.03651 303.106)',
      accent: 'oklch(0.91633 0.03651 303.106)',
      border: 'oklch(0.82875 0.01776 308.223)',
      line: 'oklch(0.82875 0.01776 308.223)',
      input: 'oklch(0.56675 0.01627 308.142)',
      ring: 'oklch(0.48593 0.03575 299.615)',
      info: 'oklch(0.49488 0.19916 260.601)',
      success: 'oklch(0.46701 0.12465 148.199)',
      warning: 'oklch(0.4917 0.11532 59.988)',
      destructive: 'oklch(0.50128 0.17832 28.705)',
    },
    dark: {
      background: 'oklch(0.18738 0.01241 300.422)',
      card: 'oklch(0.22652 0.00999 303.714)',
      popover: 'oklch(0.24451 0.01344 298.463)',
      muted: 'oklch(0.32979 0.01247 298.761)',
      surface: 'oklch(0.22652 0.00999 303.714)',
      foreground: 'oklch(0.91401 0.01366 314.754)',
      'muted-foreground': 'oklch(0.82875 0.01776 308.223)',
      faint: 'oklch(0.65664 0.01531 304.011)',
      primary: 'oklch(0.83493 0.09457 298.018)',
      'primary-foreground': 'oklch(0.3251 0.13529 291.152)',
      secondary: 'oklch(0.40052 0.034 298.591)',
      accent: 'oklch(0.40052 0.034 298.591)',
      border: 'oklch(0.39805 0.01736 303.721)',
      line: 'oklch(0.39805 0.01736 303.721)',
      input: 'oklch(0.65664 0.01531 304.011)',
      ring: 'oklch(0.83027 0.03743 303.029)',
      info: 'oklch(0.82483 0.07966 260.263)',
      success: 'oklch(0.79187 0.1427 151.592)',
      warning: 'oklch(0.83272 0.14292 74.076)',
      destructive: 'oklch(0.83449 0.06771 22.012)',
    },
    tintAlpha: { light: 0.12, dark: 0.12 },
    tints: {
      light: {
        brand: 'oklch(0.91633 0.03651 303.106)',
        info: 'oklch(0.91193 0.03956 260.147)',
        success: 'oklch(0.91127 0.05956 154.016)',
        warning: 'oklch(0.91552 0.08943 84.528)',
        destructive: 'oklch(0.92215 0.03006 22.785)',
      },
      dark: {
        brand: 'oklch(0.40052 0.034 298.591)',
        info: 'oklch(0.40933 0.16258 260.602)',
        success: 'oklch(0.38633 0.10043 148.599)',
        warning: 'oklch(0.37398 0.08342 65.748)',
        destructive: 'oklch(0.42005 0.14731 28.135)',
      },
    },
    chart: {
      light: [
        'primary',
        'oklch(0.49039 0.06053 358.445)',
        'success',
        'warning',
        'info',
      ],
      dark: [
        'primary',
        'oklch(0.8367 0.06656 359.427)',
        'success',
        'warning',
        'info',
      ],
    },
  },
  metrics: {
    height: {
      pointer: { md: 32, lg: 40 },
      touch: { lg: 56 },
    },
    density: { pointer: { pad: 16 }, touch: { pad: 16 } },
    // Material 3's `DropdownMenuVerticalPadding`: a full-bleed list keeps 8 above and below.
    item: {
      pointer: { inset: 0, pad: 12, bleed: 8 },
      touch: { inset: 0, pad: 12 },
    },
    hit: { touch: 48 },
    typography: {
      caption: { fontWeight: 500, letterSpacing: 0.5 },
      detail: { letterSpacing: 0.4 },
      body: { letterSpacing: 0.25 },
      label: { letterSpacing: 0.1 },
      title: { fontWeight: 500, letterSpacing: 0.15 },
      headline: { fontWeight: 400 },
      display: { fontWeight: 400 },
    },
  },
  elevation: { light: elevation, dark: elevation },
  surfaces: {
    card: { border: 'transparent', elevation: 1 },
    chrome: {
      light: {
        background: 'oklch(0.96728 0.01181 313.217)',
        border: 'transparent',
      },
      dark: {
        background: 'oklch(0.22652 0.00999 303.714)',
        border: 'transparent',
      },
    },
    inset: { background: 'popover', border: 'muted-foreground', shadow: null },
    raised: {
      shadow: 'sm',
      elevation: 1,
      light: { border: 'transparent' },
      dark: { border: 'transparent' },
    },
    plate: {
      shadow: null,
      elevation: 0,
      light: { background: 'secondary', border: 'transparent' },
      dark: { background: 'secondary', border: 'transparent' },
    },
    overlay: { border: 'transparent', elevation: 3 },
    modal: {
      border: 'transparent',
      elevation: 6,
      light: { background: 'oklch(0.93251 0.01479 312.24)' },
      dark: { background: 'oklch(0.2859 0.01293 298.633)' },
    },
    inverse: {
      border: 'transparent',
      shadow: 'xl',
      elevation: 6,
      light: {
        background: 'oklch(0.31066 0.01135 308.056)',
        foreground: 'oklch(0.95906 0.01235 317.742)',
      },
      dark: {
        background: 'oklch(0.91401 0.01366 314.754)',
        foreground: 'oklch(0.31066 0.01135 308.056)',
      },
    },
    glass: {
      border: 'transparent',
      shadow: 'lg',
      backdropFilter: null,
      elevation: 3,
      light: { background: 'popover' },
      dark: { background: 'popover' },
    },
    accent: {
      shadow: null,
      light: { border: 'transparent' },
      dark: { border: 'transparent' },
    },
    fill: {
      shadow: null,
      light: { background: 'primary', gradient: null, border: 'transparent' },
      dark: { background: 'primary', gradient: null, border: 'transparent' },
    },
  },
  feedback: {
    hover: {
      overlay: 0.08,
      fill: { color: 'foreground', alpha: 0.08 },
      surface: {
        shadow: 'sm',
        elevation: 1,
        light: {
          background: 'surface',
          border: 'transparent',
        },
        dark: {
          background: 'surface',
          border: 'transparent',
        },
      },
    },
    press: {
      scale: 1,
      overlay: 0.1,
      surface: {
        shadow: 'sm',
        elevation: 1,
        light: { background: 'surface', border: 'transparent' },
        dark: { background: 'surface', border: 'transparent' },
      },
      accent: { opacity: 1 },
    },
    focus: { style: 'outline', offset: 2 },
    disabled: {
      contentOpacity: 0.38,
      replaceFace: true,
      surface: {
        background: { color: 'foreground', alpha: 0.12 },
        foreground: { color: 'foreground', alpha: 0.38 },
        shadow: null,
        light: { border: 'transparent' },
        dark: { border: 'transparent' },
      },
    },
    passive: { restOpacity: 0.38, pressedOpacity: 1 },
  },
  motion: {
    state: { duration: 100, easing: 'standard' },
    fast: { duration: 150, easing: 'standard' },
    default: { duration: 250, easing: 'standard' },
    slow: { duration: 400, easing: 'emphasized-decelerate' },
    spring: { stiffness: 380, damping: 32 },
    springs: {
      snappy: { stiffness: 520, damping: 32 },
      smooth: { stiffness: 360, damping: 38 },
      bouncy: { stiffness: 320, damping: 22 },
    },
    presets: {
      popoverEnter: { fromY: -4, spring: 'smooth' },
      dialogEnter: {
        fromScale: 0.94,
        fromY: 8,
        timing: 'slow',
        spring: 'bouncy',
      },
      indicatorGlide: { spring: 'snappy' },
      reveal: { spring: 'smooth' },
      themeSwitch: { kind: 'radial-wipe', duration: 320 },
    },
  },
  controls: {
    button: {
      corner: { sm: 'full', md: 'full', lg: 'full' },
      secondary: { face: 'secondary', edge: 'none' },
      outline: { edge: 'input' },
      destructive: { edge: 'none' },
      shade: 'none',
    },
    badge: {
      corner: 'full',
      field: { corner: 8, ground: 'none', edge: 'border' },
    },
    field: {
      ground: 'muted',
      edge: { sides: false, bottom: 'muted-foreground' },
      focus: { line: true, width: 2 },
    },
    choice: {
      size: { pointer: 20, touch: 24 },
      box: { pointer: 18, touch: 22 },
      corner: { pointer: 2, touch: 3 },
      cell: 'full',
      face: 'none',
      shade: 'none',
      edge: {
        width: 2,
        color: 'muted-foreground',
        disabled: 'muted-foreground',
      },
      checked: { face: 'primary' },
      radioChecked: { face: 'none' },
    },
    // The ring a 20 / 24 ring leaves round its 10 / 12 dot; the pointer tier is the base's 5.
    indicator: { inset: { touch: 6 } },
    switch: {
      track: { pointer: [40, 24], touch: [52, 32] },
      trackOffFace: 'muted',
      small: {
        track: { pointer: [32, 20], touch: [40, 24] },
      },
      edge: { off: 2, on: 0, color: 'input' },
      knob: {
        on: { pointer: 20, touch: 24 },
        pressed: { pointer: 22, touch: 28 },
        background: { light: 'muted-foreground', dark: 'faint' },
        gradient: null,
        border: 'transparent',
        shadow: null,
        checkedBackground: 'primary-foreground',
        checkedBorder: 'transparent',
      },
    },
    rail: {
      face: 'secondary',
      shade: 'none',
      edge: { color: 'none' },
    },
    slider: {
      rail: { pointer: 4, touch: 6 },
      knob: {
        size: { pointer: 16 },
        background: 'primary',
        gradient: null,
        border: 'transparent',
        shadow: null,
      },
    },
    progress: {
      height: 4,
    },
    spinner: { trackOpacity: 0 },
    popup: { corner: 'control' },
    list: { item: { highlight: 'accent', edge: 'none' } },
    tabs: { track: { face: 'none' } },
    well: { edge: 'none' },
  },
  meta: {
    overview:
      'Material 3 Expressive (`material-web` / Compose M3) with tonal surface containers, state-layer overlays, M3 easing curves, and spatial vs. effects springs (`snappy`, `smooth`, `bouncy`).',
    elevationNote:
      'Tonal surface stepping plus Material Web Level 1–3 shadows and Android native elevation (`elevation: 1/3/6`), no backdrop blur.',
    dos: [
      'Express interaction states via M3 state-layer overlays (`hover: 0.08`, `pressed: 0.10`) with `press.scale: 1`.',
      'Use `circular` corners with underlined fields.',
    ],
    donts: ['Do not add backdrop blur or borders to M3 tonal containers.'],
  },
});

export default material;
