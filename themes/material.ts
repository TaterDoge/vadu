import { base } from '../lib/ui/base';
/**
 * Material 3 Expressive (`material-web` v34.0.21 / Compose Material 3 1.5.0) as a sparse Theme v7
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
  accent: 'system',
  extends: base,
  tokens: {
    radius: { control: 4, modal: 28, curve: 'circular' },
    fixed: { scrim: 'oklch(0 0 0 / 0.32)' },
    // M3 dynamic colour: the neutrals derive their chroma and hue from `primary` so a system
    // accent or an app's own primary re-tints them too. The offsets keep the default primary's
    // look (the values below equal the previous literals to five decimals).
    light: {
      background:
        'oklch(from {primary} 0.98379 calc(c * 0.09842097) calc(h + 28.185))',
      card: 'oklch(from {primary} 0.96728 calc(c * 0.09052583) calc(h + 19.508))',
      popover:
        'oklch(from {primary} 0.95363 calc(c * 0.11275487) calc(h + 18.534))',
      muted:
        'oklch(from {primary} 0.91401 calc(c * 0.10470642) calc(h + 21.045))',
      foreground:
        'oklch(from {primary} 0.22652 calc(c * 0.0765752) calc(h + 10.005))',
      'muted-foreground':
        'oklch(from {primary} 0.39805 calc(c * 0.13306761) calc(h + 10.012))',
      primary: 'oklch(0.49552 0.13046 293.709)',
      'primary-foreground': 'oklch(1 0 0)',
      secondary:
        'oklch(from {primary} 0.91633 calc(c * 0.27985589) calc(h + 9.397))',
      accent:
        'oklch(from {primary} 0.91633 calc(c * 0.27985589) calc(h + 9.397))',
      border:
        'oklch(from {primary} 0.82875 calc(c * 0.13613368) calc(h + 14.514))',
      line: 'oklch(from {primary} 0.82875 calc(c * 0.13613368) calc(h + 14.514))',
      input:
        'oklch(from {primary} 0.56675 calc(c * 0.12471256) calc(h + 14.433))',
      ring: 'oklch(from {primary} 0.48593 calc(c * 0.27403035) calc(h + 5.906))',
      info: 'oklch(0.49488 0.19916 260.601)',
      success: 'oklch(0.46701 0.12465 148.199)',
      warning: 'oklch(0.4917 0.11532 59.988)',
      destructive: 'oklch(0.50128 0.17832 28.705)',
    },
    dark: {
      background:
        'oklch(from {primary} 0.18738 calc(c * 0.13122555) calc(h + 2.404))',
      card: 'oklch(from {primary} 0.22652 calc(c * 0.10563604) calc(h + 5.696))',
      popover:
        'oklch(from {primary} 0.24451 calc(c * 0.14211695) calc(h + 0.445))',
      muted: 'oklch(from {primary} 0.32979 calc(c * 0.13186) calc(h + 0.743))',
      foreground:
        'oklch(from {primary} 0.91401 calc(c * 0.14444327) calc(h + 16.736))',
      'muted-foreground':
        'oklch(from {primary} 0.82875 calc(c * 0.1877974) calc(h + 10.205))',
      primary: 'oklch(0.83493 0.09457 298.018)',
      'primary-foreground':
        'oklch(from {primary} 0.3251 calc(c * 1.43058052) calc(h - 6.866))',
      secondary:
        'oklch(from {primary} 0.40052 calc(c * 0.35952205) calc(h + 0.573))',
      accent:
        'oklch(from {primary} 0.40052 calc(c * 0.35952205) calc(h + 0.573))',
      border:
        'oklch(from {primary} 0.39805 calc(c * 0.18356773) calc(h + 5.703))',
      line: 'oklch(from {primary} 0.33 calc(c * 0.18356773) calc(h + 5.703))',
      input:
        'oklch(from {primary} 0.65664 calc(c * 0.16189066) calc(h + 5.993))',
      ring: 'oklch(from {primary} 0.83027 calc(c * 0.39579148) calc(h + 5.011))',
      info: 'oklch(0.82483 0.07966 260.263)',
      success: 'oklch(0.79187 0.1427 151.592)',
      warning: 'oklch(0.83272 0.14292 74.076)',
      destructive: 'oklch(0.83449 0.06771 22.012)',
    },
    tintAlpha: { light: 0.12, dark: 0.12 },
    tints: {
      light: {
        primary:
          'oklch(from {primary} 0.91633 calc(c * 0.27985589) calc(h + 9.397))',
        info: 'oklch(0.91193 0.03956 260.147)',
        success: 'oklch(0.91127 0.05956 154.016)',
        warning: 'oklch(0.91552 0.08943 84.528)',
        destructive: 'oklch(0.92215 0.03006 22.785)',
      },
      dark: {
        primary:
          'oklch(from {primary} 0.40052 calc(c * 0.35952205) calc(h + 0.573))',
        info: 'oklch(0.40933 0.16258 260.602)',
        success: 'oklch(0.38633 0.10043 148.599)',
        warning: 'oklch(0.37398 0.08342 65.748)',
        destructive: 'oklch(0.42005 0.14731 28.135)',
      },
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
        background: 'card',
        border: null,
        borderBottom: null,
      },
      dark: {
        background: 'card',
        border: null,
        borderBottom: null,
      },
    },
    inset: {
      light: {
        background:
          'oklch(from {primary} 0.96124 calc(c * 0.03173386) calc(h - 22.34))',
      },
      dark: {
        background:
          'oklch(from {primary} 0.23027 calc(c * 0.13186) calc(h - 33.725))',
      },
      border: 'muted-foreground',
      shadow: null,
    },
    overlay: {
      elevation: 3,
      light: {
        border: 'transparent',
      },
      dark: {
        border: 'transparent',
      },
    },
    modal: {
      elevation: 6,
      light: {
        background:
          'oklch(from {primary} 0.93251 calc(c * 0.11336808) calc(h + 18.531))',
        border: 'transparent',
      },
      dark: {
        background:
          'oklch(from {primary} 0.2859 calc(c * 0.13672412) calc(h + 0.615))',
        border: 'transparent',
      },
    },
    hint: {
      shadow: 'xl',
      elevation: 6,
      light: {
        background:
          'oklch(from {primary} 0.31066 calc(c * 0.08699985) calc(h + 14.347))',
        foreground:
          'oklch(from {primary} 0.95906 calc(c * 0.09466503) calc(h + 24.033))',
        border: 'transparent',
      },
      dark: {
        background: 'foreground',
        foreground:
          'oklch(from {primary} 0.31066 calc(c * 0.12001692) calc(h + 10.038))',
        border: 'transparent',
      },
    },
    glass: {
      material: null,
      shadow: 'lg',
      elevation: 3,
      dark: {
        background: 'popover',
        border: 'transparent',
      },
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
          // The `chrome` layer's neutral: a lifted face over the page, not a tonal control fill.
          background: 'card',
          border: 'transparent',
        },
        dark: {
          background: 'card',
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
        light: {
          background: 'card',
          border: 'transparent',
        },
        dark: { background: 'card', border: 'transparent' },
      },
      primary: { opacity: 1 },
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
    // Material 3 motion tokens: duration short2 100, short3 150, medium1 250, medium4 400, long2 500;
    // easing standard cubic-bezier(0.2, 0, 0, 1), emphasized-decelerate cubic-bezier(0.05, 0.7, 0.1, 1).
    // Source: m3.material.io/styles/motion/easing-and-duration/tokens-specs.
    instant: { duration: 100, easing: 'standard' },
    fast: { duration: 150, easing: 'standard' },
    base: { duration: 250, easing: 'standard' },
    slow: { duration: 400, easing: 'emphasized-decelerate' },
    slower: { duration: 500, easing: 'emphasized-decelerate' },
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
      spin: { duration: 1000, easing: 'linear' },
      pulse: { duration: 1600, easing: 'in-out-cubic' },
      sweep: { duration: 1000, easing: 'in-out-cubic' },
      shake: { duration: 300, easing: 'out-cubic' },
      themeSwitch: { kind: 'radial-wipe', duration: 320 },
    },
  },
  controls: {
    face: {
      raised: {
        shadow: 'sm',
        elevation: 1,
        light: {
          border: 'transparent',
        },
        dark: {
          border: 'transparent',
        },
      },
      primary: {
        shadow: null,
        light: { gradient: null, border: 'transparent' },
        dark: { gradient: null, border: 'transparent' },
      },
    },
    button: {
      corner: { sm: 'full', md: 'full', lg: 'full' },
      // A selected filter chip or segment is the secondary container (`secondary`) with its on-ink.
      pressed: { face: 'secondary' },
      secondary: { face: 'secondary' },
      // Material's outlined button: a transparent container under the state layer.
      outline: { face: 'none', edge: 'input', hover: 'none', press: 'none' },
      destructive: { edge: 'none' },
      shade: 'none',
    },
    badge: {
      corner: 'full',
      field: { corner: 8, face: 'none', edge: 'border' },
    },
    field: {
      // Material 3 outlined text field (`md-comp-outlined-text-field`, material-web v34.0.21 /
      // Compose Material 3 1.5.0): transparent container, the base's 1dp `input` Outline edge on
      // all four sides and corner-extra-small (4); hover `on-surface`, focus primary at 2dp.
      face: 'transparent',
      soft: {
        face: {
          light: { color: 'foreground', alpha: 0.1 },
          dark: { color: 'foreground', alpha: 0.16 },
        },
        hover: {
          light: { color: 'foreground', alpha: 0.14 },
          dark: { color: 'foreground', alpha: 0.22 },
        },
      },
      hover: { edge: 'foreground' },
      focus: { width: 2 },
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
      radio: { checked: { face: 'none' } },
    },
    // The ring a 20 / 24 ring leaves round its 10 / 12 dot; the pointer tier is the base's 5.
    dot: { inset: { touch: 6 } },
    switch: {
      size: { pointer: [40, 24], touch: [52, 32] },
      trackOffFace: 'muted',
      small: {
        size: { pointer: [32, 20], touch: [40, 24] },
      },
      edge: { off: 2, on: 0, color: 'input' },
      thumb: {
        on: { pointer: 20, touch: 24 },
        press: { pointer: 22, touch: 28 },
        face: 'muted-foreground',
        gradient: null,
        edge: 'transparent',
        shadow: null,
        checked: { face: 'primary-foreground', edge: 'transparent' },
      },
    },
    track: {
      face: 'secondary',
      shade: 'none',
      edge: { color: 'none' },
    },
    fill: { gradient: null, edge: 'none', highlight: 'none' },
    slider: {
      height: { pointer: 4, touch: 6 },
      thumb: {
        size: { pointer: 16 },
        face: 'primary',
        gradient: null,
        edge: 'transparent',
        shadow: null,
      },
    },
    progress: {
      height: 4,
    },
    spinner: { trackOpacity: 0 },
    popup: { corner: 'control' },
    list: {
      item: {
        // Material 3 state layers on the foreground, one step each above hover/highlight:
        // focus/hover 8%, selected 12%, selected under the pointer 14%.
        // https://github.com/material-components/material-web/blob/main/docs/theming/color.md
        highlight: { color: 'foreground', alpha: 0.08 },
        selected: { color: 'foreground', alpha: 0.12 },
        selectedHover: { color: 'foreground', alpha: 0.14 },
        hover: { color: 'foreground', alpha: 0.08 },
      },
      option: {
        highlight: { color: 'foreground', alpha: 0.12 },
        selected: { color: 'foreground', alpha: 0.08 },
      },
    },
    tabs: {
      // Material's strip keeps the base's edge and inset shade (its face is bare), and the selected
      // segment keeps the secondary face in both appearances: only the gallery's strip is flat.
      track: { face: 'none', edge: { color: 'border' }, shade: 'inset' },
      indicator: {
        shadow: null,
        elevation: 0,
        light: { background: 'secondary', border: 'transparent' },
        dark: { background: 'secondary', border: 'transparent' },
      },
    },
    well: { edge: 'none' },
  },
  meta: {
    overview:
      'Material 3 Expressive (`material-web` / Compose M3) with tonal surface containers, state-layer overlays, M3 easing curves, and spatial vs. effects springs (`snappy`, `smooth`, `bouncy`).',
    elevationNote:
      'Tonal surface stepping plus Material Web Level 1–3 shadows and Android elevation through opaque fills; no glass or backdrop blur.',
    dos: [
      'Express interaction states via M3 state-layer overlays (`hover: 0.08`, `pressed: 0.10`) with `press.scale: 1`.',
      'Use `circular` corners with outlined fields.',
    ],
    donts: ['Do not add backdrop blur or borders to M3 tonal containers.'],
  },
});

export default material;
