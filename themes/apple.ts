import { base } from '../lib/ui/base';
/**
 * Apple HIG / UIKit theme (`systemBlue`, continuous corners, Liquid Glass) as a sparse
 * override over `base` (`docs/theme.md`).
 */
import { defineTheme } from '../lib/ui/schema';

/**
 * `systemBlue` is the platform's own link and accent ink; it is 4.02:1 on the light page and 3.82:1
 * on the dark popover, so it stays as Apple draws it rather than being darkened into another blue.
 */
const APPLE_ACCENT_INK =
  "Apple systemBlue (#007AFF) links and accents: the platform's colour stays as drawn at 4.02:1 on the light page (3.82:1 on the dark popover), below the 4.5 text floor";

export const apple = defineTheme({
  id: 'apple',
  label: 'Apple',
  accent: 'system',
  window: { backdrop: 'sidebar', parts: 'system' },
  extends: base,
  tokens: {
    radius: { modal: 16 },
    fixed: { scrim: 'oklch(0 0 0 / 0.4)' },
    light: {
      background: 'oklch(1 0 0)',
      card: 'oklch(1 0 0)',
      popover: 'oklch(1 0 0)',
      muted: 'oklch(0.93459 0.00268 286.348)',
      foreground: 'oklch(0 0 0)',
      'muted-foreground': 'oklch(0.53 0.0059 286.23)',
      primary: 'oklch(0.60276 0.21771 257.424)',
      'primary-foreground': 'oklch(1 0 0)',
      secondary: 'oklch(0.95241 0.00133 286.375)',
      accent: 'oklch(0.93459 0.00268 286.348)',
      border: 'oklch(0.89478 0.00135 286.373)',
      // UIColor.separator: rgb 60 60 67 at 29% light, 84 84 88 at 60% dark. Translucent, so a rule
      // lifts off whatever it sits on — a card, a field's fill, a stepper's segments — as the system's does.
      line: 'oklch(0.35885 0.01198 285.781 / 0.2)',
      input: 'oklch(0.82715 0.00276 286.339)',
      ring: 'oklch(0.60276 0.21771 257.424)',
      info: 'oklch(0.60276 0.21771 257.424)',
      success: 'oklch(0.55845 0.14614 147.502)',
      warning: 'oklch(0.54737 0.14708 48.886)',
      destructive: 'oklch(0.65421 0.23214 28.659)',
    },
    dark: {
      background: 'oklch(0 0 0)',
      card: 'oklch(0.22728 0.00382 286.092)',
      popover: 'oklch(0.2939 0.00358 286.177)',
      muted: 'oklch(0.31868 0.00703 285.994)',
      foreground: 'oklch(1 0 0)',
      'muted-foreground': 'oklch(0.68188 0.01016 286.127)',
      primary: 'oklch(0.62425 0.20558 255.486)',
      'primary-foreground': 'oklch(1 0 0)',
      secondary: 'oklch(0.31868 0.00703 285.994)',
      accent: 'oklch(0.31868 0.00703 285.994)',
      border: 'oklch(0.3301 0.00522 286.11)',
      line: 'oklch(0.44729 0.00645 286.136 / 0.6)',
      input: 'oklch(0.36496 0.00509 286.145)',
      ring: 'oklch(0.62425 0.20558 255.486)',
      info: 'oklch(0.62425 0.20558 255.486)',
      success: 'oklch(0.75555 0.20825 146.984)',
      warning: 'oklch(0.78237 0.17106 67.223)',
      destructive: 'oklch(0.6633 0.22361 28.292)',
    },
    tintAlpha: { light: 0.12, dark: 0.12 },
  },
  metrics: {
    height: { touch: { md: 44, lg: 56 } },
    density: { pointer: { pad: 16 }, touch: { pad: 16 } },
    item: { touch: { inset: 0, pad: 16 } },
    stroke: { hairline: 0.5 },
    typography: { label: { fontWeight: 400 } },
  },
  elevation: {
    light: {
      sm: '0 1px 2px oklch(0 0 0 / 0.12)',
      md: null,
      lg: '0 0 0 0.5px oklch(0 0 0 / 0.08), 0 8px 24px oklch(0 0 0 / 0.14)',
      xl: '0 0 0 0.5px oklch(0 0 0 / 0.08), 0 18px 48px oklch(0 0 0 / 0.2)',
      inset: null,
      edgeSurface: '0 0 0 0.5px oklch(0 0 0 / 0.08)',
      edgeAccent: null,
    },
    dark: {
      sm: '0 1px 2px oklch(0 0 0 / 0.2)',
      md: null,
      lg: '0 0 0 0.5px oklch(1 0 0 / 0.1), 0 8px 24px oklch(0 0 0 / 0.38)',
      xl: '0 0 0 0.5px oklch(1 0 0 / 0.1), 0 18px 48px oklch(0 0 0 / 0.5)',
      inset: null,
      edgeSurface: '0 0 0 0.5px oklch(1 0 0 / 0.1)',
      edgeAccent: null,
    },
  },
  surfaces: {
    card: { shadow: null },
    chrome: {
      material: 'acrylic',
      light: {
        background: 'oklch(0.96257 0.00665 286.274)',
        border: 'oklch(0 0 0 / 0.1)',
        borderBottom: null,
      },
      dark: {
        background: 'oklch(0.22728 0.00382 286.092)',
        border: 'oklch(1 0 0 / 0.1)',
        borderBottom: null,
      },
    },
    inset: {
      border: 'input',
      shadow: null,
      light: { background: 'oklch(0.96257 0.00665 286.274)' },
      dark: { background: 'oklch(0.29471 0.00718 285.951)' },
    },
    // Reading panels (menus, popovers, dialogs, tooltips) name the shared material; the runtime
    // ladder draws it as the system material, CSS fill or final Solid fill.
    overlay: {
      material: 'acrylic',
      light: { border: 'transparent' },
      dark: { border: 'transparent' },
    },
    modal: {
      material: 'acrylic',
      intensity: 1,
      light: { border: 'transparent' },
      dark: { background: 'popover', border: 'transparent' },
    },
    hint: {
      material: 'acrylic',
      light: { border: 'transparent' },
      dark: { border: 'transparent' },
    },
  },
  feedback: {
    hover: {
      fill: { color: 'foreground', alpha: 0.06 },
      surface: {
        light: {
          background: { color: 'foreground', alpha: 0.06 },
          border: 'transparent',
        },
        dark: {
          background: { color: 'foreground', alpha: 0.06 },
          border: 'transparent',
        },
      },
    },
    focus: {
      haloOpacity: 0.5,
    },
    press: {
      stretch: 0.12,
      follow: 6,
      surface: {
        shadow: null,
        light: {
          background: { color: 'foreground', alpha: 0.16 },
          border: 'transparent',
        },
        dark: {
          background: { color: 'foreground', alpha: 0.2 },
          border: 'transparent',
        },
      },
      primary: { opacity: 0.72 },
    },
    disabled: {
      contentOpacity: 0.4,
    },
  },
  motion: {
    // Apple keeps the shared NSH guide timing roles (120/180/240/360/500, out-cubic) and refines
    // continuous spring motion through its own springs and presets (Apple HIG Motion).
    spring: { stiffness: 360, damping: 30 },
    springs: {
      snappy: { stiffness: 520, damping: 34 },
      smooth: { stiffness: 340, damping: 34 },
      bouncy: { stiffness: 380, damping: 26 },
    },
    presets: {
      popoverEnter: { fromScale: 0.94, fromY: -4, spring: 'smooth' },
      dialogEnter: { fromScale: 0.94, fromY: 8, spring: 'bouncy' },
      indicatorGlide: { spring: 'snappy' },
      reveal: { spring: 'smooth' },
      press: { spring: 'snappy' },
      spin: { duration: 900, easing: 'linear' },
      pulse: { duration: 1800, easing: 'in-out-cubic' },
      sweep: { duration: 900, easing: 'in-out-cubic' },
      shake: { duration: 350, easing: 'out-cubic' },
      themeSwitch: { kind: 'dissolve', duration: 240 },
    },
  },
  controls: {
    face: {
      // NSPopUpButton / NSButton (rounded bezel): white face in light with a hairline edge and a small
      // drop shadow; a lighter grey lift in dark with a top highlight and no cast shadow. The edge
      // comes from `controls.button.outline.edge` where the border stays transparent.
      raised: {
        light: {
          background: 'oklch(1 0 0)',
          border: 'transparent',
          shadow: '0 0.5px 1px oklch(0 0 0 / 0.12)',
        },
        dark: {
          background: 'oklch(0.36 0.004 286.1)',
          border: 'transparent',
          shadow: null,
          sheen: [
            { y: 1, blur: 0, color: { color: 'foreground', alpha: 0.08 } },
          ],
        },
      },
      primary: {
        shadow: null,
        light: { gradient: null, border: 'transparent' },
        dark: { gradient: null, border: 'transparent' },
      },
    },
    button: {
      corner: {
        sm: { pointer: 5, touch: 'full' },
        md: { pointer: 6, touch: 'full' },
        lg: { pointer: 'full', touch: 'full' },
      },
      // On is the system blue with white, as NSSegmentedControl and a toolbar's selected tool draw it.
      pressed: { face: 'primary', ink: 'primary-foreground' },
      // The raised bezel's white (a lifted grey in dark) and its drop, inside a thin edge.
      outline: {
        face: { light: 'oklch(1 0 0)', dark: 'oklch(0.36 0.004 286.1)' },
        edge: { color: 'foreground', alpha: 0.14 },
        hover: {
          light: 'oklch(0.962 0.0013 286.4)',
          dark: 'oklch(0.4 0.005 286.1)',
        },
        press: {
          light: 'oklch(0.925 0.0018 286.3)',
          dark: 'oklch(0.45 0.006 286.1)',
        },
        shade: { face: 'raised' },
      },
      secondary: {
        face: 'secondary',
        // Opaque steps from the fill: a wash would read lighter than the rest fill on black.
        hover: {
          light: 'oklch(0.915 0.002 286.3)',
          dark: 'oklch(0.375 0.007 286)',
        },
        press: {
          light: 'oklch(0.87 0.002 286.3)',
          dark: 'oklch(0.43 0.007 286)',
        },
      },
      destructive: { edge: 'none' },
      shade: 'none',
    },
    badge: { corner: 'full', field: { corner: 'full' } },
    field: {
      face: { light: 'card', dark: 'background' },
      shade: 'inset',
      // macOS search-field quaternary fill: black 5% light, white 10% dark; hover deepens a step.
      soft: {
        face: {
          light: { color: 'foreground', alpha: 0.05 },
          dark: { color: 'foreground', alpha: 0.1 },
        },
        hover: {
          light: { color: 'foreground', alpha: 0.07 },
          dark: { color: 'foreground', alpha: 0.14 },
        },
      },
      // In the dark the default field is `background`: a well under the card, as
      // NSTextField draws it, so this edge is what tells it from the page.
      edge: {
        color: { light: 'border', dark: 'input' },
        bottom: { light: 'border', dark: 'input' },
      },
      // System fields deepen with a soft grey step, not the near-black muted ink; foreground
      // at 30% works over both light and dark resting edges.
      hover: { edge: { color: 'foreground', alpha: 0.3 } },
      focus: { shape: 'ring' },
    },
    choice: {
      corner: { pointer: 4 },
      cell: 'full',
      face: { light: 'muted', dark: 'secondary' },
      shade: 'none',
      edge: { color: 'none', disabled: 'none' },
    },
    switch: {
      // NSSwitch's regular control size; `small` is its small one (44 × 20), and `lg`, one step above,
      // comes to its large one (64 × 28).
      size: { pointer: [54, 24], touch: [63, 28] },
      trackOffFace: {
        light: 'oklch(0.928 0.004 286.3)',
        dark: { surface: 'inset' },
      },
      small: {
        size: { pointer: [44, 20], touch: [48, 22] },
        thumb: { pointer: [26, 16], touch: [28, 18] },
      },
      edge: { off: 0, on: 0, color: 'none' },
      thumb: {
        size: { pointer: [31, 20], touch: [37, 24] },
        // Liquid Glass: a held thumb lifts out of the track, about a third larger, and turns clear.
        press: { pointer: [41, 27], touch: [49, 32] },
        pressOpacity: 0.5,
        face: 'primary-foreground',
        gradient: null,
        edge: 'transparent',
        checked: { face: 'primary-foreground', edge: 'transparent' },
      },
    },
    track: {
      face: { light: 'muted', dark: 'oklch(0.34609 0.00689 286.034)' },
      shade: 'none',
      edge: { color: 'none' },
    },
    fill: { gradient: null, edge: 'none', highlight: 'none' },
    slider: {
      height: { pointer: 4, touch: 6 },
      band: { pointer: 24 },
      thumb: {
        size: { pointer: [20, 16], touch: [37, 24] },
        dragging: { pointer: [27, 21], touch: [49, 32] },
        draggingOpacity: 0.5,
        face: 'primary-foreground',
        gradient: null,
        edge: 'border',
      },
    },
    progress: { height: 8 },
    spinner: { trackOpacity: 0, shape: 'petals' },
    // The gallery's neutral state layers are inherited; an app that wants AppKit's emphasized accent
    // selection sets it on the row.
    list: {
      // A selected row in a sidebar or list is AppKit's own selection material; popup rows keep
      // the solid accent under white content.
      item: { selectedMaterial: 'system' },
      option: { highlight: 'primary' },
    },
    // UISegmentedControl / NSSegmentedControl: the track is `tertiarySystemFill` (rgb 118 118 128 at
    // 12% light, 24% dark) with no edge, so it reads on any ground; the selected segment is white in
    // light and `systemGray` (#636366) in dark, a step above the track rather than a well below it.
    tabs: {
      track: {
        face: {
          light: 'oklch(0.56919 0.01523 285.906 / 0.12)',
          dark: 'oklch(0.56919 0.01523 285.906 / 0.24)',
        },
        // Apple's strip keeps the base well's inset shade: only the gallery's strip is flat.
        shade: 'inset',
      },
      // UISegmentedControl's selected title is semibold; NSSegmentedControl keeps it regular.
      selectedWeight: { pointer: 400, touch: 600 },
      // The selected segment's fill alone separates it from the track in both modes; it draws no
      // shadow. UISegmentedControl's own two-layer shadow (`0 3px 8px` at 12%) turns into a gray
      // halo at 3x.
      indicator: {
        border: 'transparent',
        light: {
          border: 'transparent',
          shadow: null,
        },
        dark: {
          background: 'oklch(0.5007 0.0047 286.229)',
          border: 'transparent',
          shadow: null,
        },
      },
    },
    well: { edge: 'none' },
  },
  meta: {
    overview:
      'Apple Human Interface Guidelines / UIKit system palette (`systemBlue`, `systemBackground`, `label`) with Retina 0.5px hairlines, continuous corners, and the material ladder on the chrome, reading panels and dock layer: native platform backdrops on iOS and macOS, system glass on iOS 26+ and macOS 26+, CSS fill where the platform has no system material, and Solid last.',
    elevationNote:
      "Apple names the shared material table: `chrome`, `overlay` and `hint` use `acrylic`, `modal` uses `acrylic` at intensity 1, and `dock` stays on regular glass. Native views draw the system material, the CSS rung draws the material's opacity and filter where the platform cannot, and Solid paints the layer's own opaque fill last; macOS chrome still blends behind the window. Motion uses snappy, smooth, and bouncy springs.",
    dos: [
      'Respect pointer (macOS) vs touch (iOS 44pt hit target) metrics and continuous squircle corners.',
      'Spread `resolveSurface({ role }).platformProps` on views that draw glass.',
    ],
    donts: [
      'Do not replace Retina 0.5px hairlines with thick borders or circular corners.',
    ],
    contrastWaivers: [
      {
        fg: 'field.edge',
        bg: 'background',
        source:
          'Apple separator is a 0.5px hairline (HIG `separator` colors); the control fill does not separate from this ground, so the edge stays below 3:1',
      },
      {
        fg: 'field.edge',
        bg: 'card',
        source:
          'Apple separator is a 0.5px hairline (HIG `separator` colors); the control fill does not separate from this ground, so the edge stays below 3:1',
      },
      {
        fg: 'muted-foreground',
        bg: 'muted',
        source: 'Apple secondaryLabel (#3C3C43 at 60%)',
      },
      {
        fg: 'primary-foreground',
        bg: 'primary',
        source: 'white on Apple systemBlue',
      },
      {
        fg: 'primary-foreground',
        bg: 'controls.face.primary',
        source: 'white on Apple systemBlue',
      },
      { fg: 'primary-ink', bg: 'background', source: APPLE_ACCENT_INK },
      { fg: 'primary-ink', bg: 'card', source: APPLE_ACCENT_INK },
      { fg: 'primary-ink', bg: 'popover', source: APPLE_ACCENT_INK },
    ],
  },
});

export default apple;
