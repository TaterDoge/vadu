import { base } from '../lib/ui/base';
/**
 * Solid Glass (`deeplethe/solid-glass`, MIT) as a sparse Theme v7 override over `base`
 * (`docs/theme.md`).
 */
import { defineTheme, type MaterialSpec } from '../lib/ui/schema';

/** Cross-platform `liquid-glass` layer spec with per-mode fallback & optics. */
function solidLiquidGlass(
  variant: 'clear' | 'regular',
  tintAlpha: { readonly light: number; readonly dark: number },
  fallbackOpacity: number,
  mode: 'light' | 'dark',
): MaterialSpec {
  return {
    preset: `liquid-glass/${variant}`,
    tintAlpha: tintAlpha[mode],
    fallbackOpacity,
    // The lens answers what sits behind it: this theme's glass is a thin white fill, which would
    // vanish over a light page, so the tint darkens over something bright and lifts over something
    // dark (`adaptive` in the optics shader).
    optics: { adaptive: 0.7 },
    sheen: [
      {
        y: 1,
        blur: 0,
        color: mode === 'light' ? 'oklch(1 0 0 / 0.65)' : 'oklch(1 0 0 / 0.18)',
      },
    ],
  };
}

/**
 * A reading panel's glass: the `liquid-glass/regular` blur and tint without its lens. Menus,
 * dialogs and tooltips are not a layer of glass over the page but a surface that must read on its
 * own, so they blur and tint and never refract (the `glass` role is this theme's one lens here).
 */
function solidPanelGlass(
  tintAlpha: { readonly light: number; readonly dark: number },
  fallbackOpacity: number,
  mode: 'light' | 'dark',
): MaterialSpec {
  return {
    backdrop: { blur: 12, saturate: 1.6 },
    tintAlpha: tintAlpha[mode],
    fallbackOpacity,
    // A light hairline over the tint, as the lens draws its own rim; the layer's dark border would
    // read as a seam on a blurred panel.
    edge: mode === 'light' ? 'oklch(1 0 0 / 0.6)' : 'oklch(1 0 0 / 0.18)',
    sheen: [
      {
        y: 1,
        blur: 0,
        color: mode === 'light' ? 'oklch(1 0 0 / 0.65)' : 'oklch(1 0 0 / 0.18)',
      },
    ],
  };
}

export const solidGlass = defineTheme({
  id: 'solid-glass',
  label: 'Solid Glass',
  extends: base,
  tokens: {
    radius: { control: 11, container: 14, modal: 20 },
    fixed: { scrim: 'oklch(0 0 0 / 0.5)' },
    light: {
      background: 'oklch(0.925 0.007 265)',
      card: 'oklch(0.95776 0.00577 264.532)',
      popover: 'oklch(0.98192 0.00286 264.542)',
      muted: 'oklch(0.3 0.02 265 / 0.07)',
      surface: 'oklch(1 0 0 / 0.55)',
      foreground: 'oklch(0.16 0 0)',
      'muted-foreground': 'oklch(0.47 0 0)',
      faint: 'oklch(0.7 0 0)',
      primary: 'oklch(0.2 0 0)',
      'primary-foreground': 'oklch(0.985 0 0)',
      secondary: 'oklch(1 0 0 / 0.55)',
      accent: 'oklch(0.3 0.02 265 / 0.09)',
      brand: 'oklch(0.49 0.12 165)',
      border: 'oklch(0.3 0.02 265 / 0.13)',
      line: 'var(--border)',
      input: 'oklch(0.3 0.02 265 / 0.14)',
      ring: 'oklch(0.2 0 0 / 0.5)',
      info: 'oklch(0.56 0.16 248)',
      success: 'oklch(0.58 0.15 152)',
      warning: 'oklch(0.66 0.16 58)',
      destructive: 'oklch(0.577 0.245 27.325)',
    },
    dark: {
      background: 'oklch(0.16 0 0)',
      card: 'oklch(0.23075 0 0)',
      popover: 'oklch(0.21779 0 0)',
      muted: 'oklch(1 0 0 / 0.07)',
      surface: 'oklch(1 0 0 / 0.07)',
      foreground: 'oklch(0.985 0 0)',
      'muted-foreground': 'oklch(0.72 0 0)',
      faint: 'oklch(0.52 0 0)',
      primary: 'oklch(0.94 0 0)',
      'primary-foreground': 'oklch(0.18 0 0)',
      secondary: 'oklch(1 0 0 / 0.07)',
      accent: 'oklch(1 0 0 / 0.08)',
      brand: 'oklch(0.78 0.13 166)',
      border: 'oklch(1 0 0 / 0.11)',
      line: 'var(--border)',
      input: 'oklch(1 0 0 / 0.08)',
      ring: 'oklch(1 0 0 / 0.4)',
      info: 'oklch(0.68 0.15 250)',
      success: 'oklch(0.74 0.16 152)',
      warning: 'oklch(0.77 0.15 62)',
      destructive: 'oklch(0.704 0.191 22.216)',
    },
    tintAlpha: { dark: 0.1 },
    tints: {
      light: { brand: 'oklch(0.68 0.13 165 / 0.12)' },
      dark: { brand: 'oklch(0.78 0.13 166 / 0.15)' },
    },
    chart: {
      light: [
        'oklch(0.7 0 0)',
        'oklch(0.54 0 0)',
        'oklch(0.44 0 0)',
        'oklch(0.35 0 0)',
        'oklch(0.27 0 0)',
      ],
      dark: [
        'oklch(0.94 0 0)',
        'oklch(0.83 0 0)',
        'oklch(0.69 0 0)',
        'oklch(0.56 0 0)',
        'oklch(0.44 0 0)',
      ],
    },
  },
  elevation: {
    light: {
      sm: '0 1px 2px oklch(0.25 0.03 265 / 0.06)',
      md: '0 1px 2px oklch(0.25 0.03 265 / 0.06), 0 12px 32px -14px oklch(0.3 0.06 265 / 0.28)',
      lg: 'inset 0 1px 0 oklch(1 0 0 / 0.9), inset 0 -1px 0 oklch(0.38 0.03 265 / 0.16), 0 24px 60px -18px oklch(0.3 0.06 265 / 0.28), 0 6px 16px -6px oklch(0.25 0.03 265 / 0.14)',
      xl: 'inset 0 1px 0 oklch(1 0 0 / 0.9), inset 0 -1px 0 oklch(0.38 0.03 265 / 0.16), 0 24px 60px -18px oklch(0.3 0.06 265 / 0.28), 0 6px 16px -6px oklch(0.25 0.03 265 / 0.14)',
      inset:
        'inset 0 1px 1.5px oklch(0.3 0.06 265 / 0.14), inset 0 -1px 0 oklch(1 0 0 / 0.85)',
      edgeSurface:
        'inset 0 1px 0 oklch(1 0 0 / 0.9), inset 0 0 0 1px oklch(1 0 0 / 0.35)',
      edgeAccent:
        'inset 0 1px 0 oklch(1 0 0 / 0.3), inset 0 -1px 0 oklch(0 0 0 / 0.203), inset 0 0 0 1px oklch(1 0 0 / 0.07), 0 1px 2px oklch(0.25 0.03 265 / 0.06), 0 8px 18px -9px oklch(0.3 0.06 265 / 0.28)',
    },
    dark: {
      sm: '0 1px 2px oklch(0 0 0 / 0.1)',
      md: '0 1px 2px oklch(0 0 0 / 0.1), 0 12px 32px -14px oklch(0 0 0 / 0.6)',
      lg: 'inset 0 1px 0 oklch(1 0 0 / 0.16), 0 24px 60px -18px oklch(0 0 0 / 0.6), 0 6px 16px -6px oklch(0 0 0 / 0.22)',
      xl: 'inset 0 1px 0 oklch(1 0 0 / 0.16), 0 24px 60px -18px oklch(0 0 0 / 0.6), 0 6px 16px -6px oklch(0 0 0 / 0.22)',
      inset:
        'inset 0 1px 1.5px oklch(0 0 0 / 0.38), inset 0 -1px 0 oklch(1 0 0 / 0.09)',
      edgeSurface:
        'inset 0 1px 0 oklch(1 0 0 / 0.11), inset 0 0 0 1px oklch(1 0 0 / 0.04)',
      edgeAccent:
        'inset 0 1px 0 oklch(1 0 0), inset 0 -1px 0 oklch(0 0 0 / 0.099), inset 0 0 0 1px oklch(0 0 0 / 0.07), 0 1px 2px oklch(0 0 0 / 0.1), 0 8px 18px -9px oklch(0 0 0 / 0.6)',
    },
  },
  surfaces: {
    chrome: {
      light: {
        background: 'oklch(0.9 0.008 265)',
        border: 'line',
        material: { preset: 'vibrancy/chrome', fallbackOpacity: 0.88 },
      },
      dark: {
        background: 'oklch(0.12 0 0)',
        border: 'line',
        material: { preset: 'vibrancy/chrome', fallbackOpacity: 0.88 },
      },
    },
    inset: {
      light: { background: 'oklch(0.96648 0.00454 258.325)' },
      dark: { background: 'oklch(0.27274 0 0)' },
    },
    raised: {
      border: 'line',
      light: { border: 'line' },
      dark: { border: 'line' },
    },
    overlay: {
      backdropFilter: null,
      light: {
        background: { color: 'popover', alpha: 0.8 },
        border: 'oklch(0.38 0.03 265 / 0.22)',
        material: solidPanelGlass({ light: 0.42, dark: 0.38 }, 0.82, 'light'),
      },
      dark: {
        background: { color: 'popover', alpha: 0.82 },
        border: 'oklch(1 0 0 / 0.13)',
        material: solidPanelGlass({ light: 0.42, dark: 0.38 }, 0.82, 'dark'),
      },
    },
    modal: {
      backdropFilter: null,
      light: {
        background: { color: 'card', alpha: 0.86 },
        material: solidPanelGlass({ light: 0.48, dark: 0.44 }, 0.84, 'light'),
      },
      dark: {
        background: { color: 'card', alpha: 0.88 },
        material: solidPanelGlass({ light: 0.48, dark: 0.44 }, 0.84, 'dark'),
      },
    },
    hint: {
      backdropFilter: null,
      light: {
        background: { color: 'popover', alpha: 0.82 },
        border: 'oklch(0.38 0.03 265 / 0.22)',
        material: solidPanelGlass({ light: 0.42, dark: 0.38 }, 0.82, 'light'),
      },
      dark: {
        background: { color: 'popover', alpha: 0.84 },
        border: 'oklch(1 0 0 / 0.13)',
        material: solidPanelGlass({ light: 0.42, dark: 0.38 }, 0.82, 'dark'),
      },
    },
    glass: {
      background: 'surface',
      border: 'line',
      // Clears the base `blur(20px)` so this layer uses the `liquid-glass` WGSL shader directly.
      backdropFilter: null,
      light: {
        background: 'surface',
        material: solidLiquidGlass(
          'clear',
          { light: 0.14, dark: 0.12 },
          0.76,
          'light',
        ),
      },
      // Dark `surface` is white at 0.07. The fallback opacity is 0.76, so this face uses the
      // dark card at 0.72 instead of raising the shared `surface` token.
      dark: {
        background: { color: 'card', alpha: 0.72 },
        material: solidLiquidGlass(
          'clear',
          { light: 0.14, dark: 0.12 },
          0.76,
          'dark',
        ),
      },
    },
    primary: {
      light: {
        background: { color: 'primary', alpha: 0.88 },
        gradient: null,
        border: 'oklch(0.2 0 0 / 0.685)',
      },
      dark: {
        background: { color: 'primary', alpha: 0.86 },
        gradient: null,
        border: 'oklch(0.967 0 0 / 0.667)',
      },
    },
  },
  feedback: {
    hover: {
      fill: { light: 'oklch(0.3 0.02 265 / 0.1)', dark: 'oklch(1 0 0 / 0.08)' },
      surface: {
        light: {
          background: 'oklch(0.3 0.02 265 / 0.1)',
          border: 'line',
        },
        dark: {
          background: 'oklch(1 0 0 / 0.08)',
          border: 'line',
        },
      },
    },
    press: {
      scale: 1.03,
      compactScale: 1.015,
      stretch: 0.1,
      follow: 4,
      light: 0.4,
      surface: {
        border: 'line',
        light: { background: { color: 'muted', alpha: 0.26 }, border: 'line' },
        dark: { background: { color: 'muted', alpha: 0.11 }, border: 'line' },
      },
    },
  },
  motion: {
    spring: { stiffness: 280, damping: 26 },
    springs: {
      snappy: { stiffness: 420, damping: 32 },
      smooth: { stiffness: 280, damping: 30 },
      bouncy: { stiffness: 300, damping: 24 },
    },
    presets: {
      popoverEnter: { spring: 'smooth', fromBlur: 6 },
      dialogEnter: { spring: 'bouncy', fromBlur: 8 },
      indicatorGlide: { spring: 'snappy' },
      reveal: { spring: 'smooth' },
      themeSwitch: { kind: 'dissolve', duration: 260 },
    },
  },
  controls: {
    tabs: {
      indicator: {
        border: 'line',
        light: { background: 'oklch(1 0 0 / 0.6)', border: 'line' },
        dark: { background: 'oklch(1 0 0 / 0.06)', border: 'line' },
      },
    },
    button: {
      secondary: { face: 'secondary', edge: 'line' },
      destructive: { edge: 'none' },
    },
    field: {
      face: { light: 'oklch(1 0 0 / 0.6)', dark: 'oklch(1 0 0 / 0.06)' },
      focus: { color: 'ring' },
    },
    switch: {
      thumb: {
        face: { dark: 'oklch(0.97 0 0)' },
        gradient: null,
        edge: 'transparent',
        checked: { face: 'primary-foreground', edge: 'transparent' },
      },
    },
    track: {
      face: {
        light: 'oklch(0.3 0.02 265 / 0.15)',
        dark: 'oklch(1 0 0 / 0.13)',
      },
    },
    slider: {
      thumb: {
        face: { surface: 'glass' },
        gradient: null,
        edge: 'line',
      },
    },
  },
  meta: {
    overview:
      'Solid Glass (`deeplethe/solid-glass`, MIT): cross-platform Liquid Glass (`glass`), blurred reading panels (`overlay`, `hint`, `modal`), Vibrancy (`chrome`), one control lens (`slider.thumb`), press light/stretch, blur-focus entrance, and multi-tier springs (`snappy`, `smooth`, `bouncy`).',
    elevationNote:
      "Layered Liquid Glass refraction on `glass` and the slider's thumb (`clear`), blurred tint on reading panels, `vibrancy` chrome, and soft ambient shadows.",
    dos: [
      'Let Liquid Glass controls swell slightly on press (`press.scale: 1.03`) and brighten via `press.light`.',
    ],
    donts: ['Do not stack opaque fills behind translucent glass surfaces.'],
    contrastWaivers: [
      {
        fg: 'choice.edge',
        bg: 'card',
        source:
          'Solid Glass hairline glass border: the checkbox fill does not separate from a card, the edge stays a quiet hairline',
      },
    ],
  },
});

export default solidGlass;
