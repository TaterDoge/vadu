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
    light: {
      background: 'oklch(0.98379 0.01284 321.894)',
      card: 'oklch(0.96728 0.01181 313.217)',
      popover: 'oklch(0.95363 0.01471 312.243)',
      muted: 'oklch(0.91401 0.01366 314.754)',
      foreground: 'oklch(0.22652 0.00999 303.714)',
      'muted-foreground': 'oklch(0.39805 0.01736 303.721)',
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
      foreground: 'oklch(0.91401 0.01366 314.754)',
      'muted-foreground': 'oklch(0.82875 0.01776 308.223)',
      primary: 'oklch(0.83493 0.09457 298.018)',
      'primary-foreground': 'oklch(0.3251 0.13529 291.152)',
      secondary: 'oklch(0.40052 0.034 298.591)',
      accent: 'oklch(0.40052 0.034 298.591)',
      border: 'oklch(0.39805 0.01736 303.721)',
      line: 'oklch(0.33 0.01736 303.721)',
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
        primary: 'oklch(0.91633 0.03651 303.106)',
        info: 'oklch(0.91193 0.03956 260.147)',
        success: 'oklch(0.91127 0.05956 154.016)',
        warning: 'oklch(0.91552 0.08943 84.528)',
        destructive: 'oklch(0.92215 0.03006 22.785)',
      },
      dark: {
        primary: 'oklch(0.40052 0.034 298.591)',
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
        background: 'oklch(0.96728 0.01181 313.217)',
        border: null,
        borderBottom: null,
      },
      dark: {
        background: 'oklch(0.22652 0.00999 303.714)',
        border: null,
        borderBottom: null,
      },
    },
    inset: { background: 'popover', border: 'muted-foreground', shadow: null },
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
        background: 'oklch(0.93251 0.01479 312.24)',
        border: 'transparent',
      },
      dark: {
        background: 'oklch(0.2859 0.01293 298.633)',
        border: 'transparent',
      },
    },
    hint: {
      shadow: 'xl',
      elevation: 6,
      light: {
        background: 'oklch(0.31066 0.01135 308.056)',
        foreground: 'oklch(0.95906 0.01235 317.742)',
        border: 'transparent',
      },
      dark: {
        background: 'oklch(0.91401 0.01366 314.754)',
        foreground: 'oklch(0.31066 0.01135 308.056)',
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
    primary: {
      shadow: null,
      light: { gradient: null, border: 'transparent' },
      dark: { gradient: null, border: 'transparent' },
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
          background: 'oklch(0.96728 0.01181 313.217)',
          border: 'transparent',
        },
        dark: {
          background: 'oklch(0.22652 0.00999 303.714)',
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
          background: 'oklch(0.96728 0.01181 313.217)',
          border: 'transparent',
        },
        dark: {
          background: 'oklch(0.22652 0.00999 303.714)',
          border: 'transparent',
        },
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
    button: {
      corner: { sm: 'full', md: 'full', lg: 'full' },
      // A selected filter chip or segment is the secondary container (`secondary`) with its on-ink.
      pressed: { face: 'secondary' },
      secondary: { face: 'secondary', edge: 'none' },
      outline: { edge: 'input' },
      destructive: { edge: 'none' },
      shade: 'none',
    },
    badge: {
      corner: 'full',
      field: { corner: 8, face: 'none', edge: 'border' },
    },
    field: {
      // M3 exposed dropdown / picker triggers rest as the outlined button (transparent container,
      // 1dp Outline edge, 4 corner); plain inputs keep the field recipe.
      trigger: 'button',
      face: 'muted',
      // M3's secondary container as the soft fill; hover steps to the neutral surface container.
      soft: { face: 'secondary', hover: 'muted' },
      edge: { sides: false, bottom: 'muted-foreground' },
      hover: { edge: 'muted-foreground' },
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
        // Material 3 focus/hover state layer on the foreground, over the selected container.
        // https://github.com/material-components/material-web/blob/main/docs/theming/color.md
        highlight: { color: 'foreground', alpha: 0.08 },
        // The neutral surface container (`muted`): Material 3 paints a selected item in the
        // secondary container, but its `secondary` and `accent` are tinted, and a library's
        // default selection is the neutral grey; an app that wants the container sets it on the row.
        selected: 'muted',
        // Pointer-over is Material 3's hover state layer, as the highlight; the inherited `accent`
        // here would be the tinted secondary container.
        hover: { color: 'foreground', alpha: 0.08 },
      },
      option: { highlight: { color: 'foreground', alpha: 0.08 } },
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
      'Use `circular` corners with underlined fields.',
    ],
    donts: ['Do not add backdrop blur or borders to M3 tonal containers.'],
  },
});

export default material;
