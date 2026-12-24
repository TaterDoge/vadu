/**
 * The material table: one definition per material, shared by every theme. A material carries the
 * system parameters for each platform. Themes and roles name a material; a theme may override a
 * few fields of one.
 */

import type { BackdropMaterial, MacOsBackdrop } from 'nsh';

import type { AppTheme, ColorExpr, GlassEffectName, Mode } from './schema';

/** The hairline glass edge, per appearance: light hairline on light, faint white on dark. */
export const GLASS_EDGE = {
  light: '#FFFFFF99',
  dark: '#FFFFFF2E',
} as const;

/** The minimum opacity for CSS material fills on reading layers (modal, popover, toast, tooltip). */
export const MATERIAL_READ_FLOOR = { light: 0.85, dark: 0.96 } as const;

/** The minimum opacity for CSS material fills on Linux, where no blur is drawn. */
export const MATERIAL_LINUX_FLOOR = { light: 0.92, dark: 0.96 } as const;

/** The 135° highlight gradient of glass-class materials drawn in the CSS rung. */
export const MATERIAL_CSS_GRADIENT = {
  light:
    'linear-gradient(135deg, rgba(255, 255, 255, 0.10) 0%, rgba(255, 255, 255, 0) 38%, rgba(255, 255, 255, 0) 68%, rgba(255, 255, 255, 0.04) 100%)',
  dark: 'linear-gradient(135deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0) 38%, rgba(255, 255, 255, 0) 68%, rgba(255, 255, 255, 0.03) 100%)',
} as const;

/** The brightest alpha of the CSS highlight gradient per appearance (its 0% stop). */
export const MATERIAL_CSS_GRADIENT_HIGHLIGHT = {
  light: 0.1,
  dark: 0.08,
} as const;

/** The top inner highlight of glass-class materials drawn in the CSS rung. */
export const MATERIAL_CSS_TOP_HIGHLIGHT = {
  light: 'rgba(255, 255, 255, 0.5)',
  dark: 'rgba(255, 255, 255, 0.2)',
} as const;

/**
 * What a material is tinted with: a colour, or `{ fill: alpha }` for more of the layer's own fill.
 * An inverted layer (a dark tooltip in a light theme) keeps its ink readable only under its own fill.
 */
export type TintExpr = ColorExpr | { readonly fill: number };

/** Whether a tint is the layer's own fill rather than a colour of its own. */
export function isFillTint(tint: TintExpr): tint is { readonly fill: number } {
  return typeof tint === 'object' && 'fill' in tint;
}

/** A tint: one for both appearances or one per appearance. */
export type MaterialTint =
  TintExpr | { readonly light: TintExpr; readonly dark: TintExpr };

/** The fields a material definition and a theme override share. */
export interface MaterialFields {
  /** Platforms with Liquid Glass draw system glass; omitted draws no glass. */
  readonly glass?: GlassEffectName;
  /** The iOS `backdropMaterial`, drawn at full strength. */
  readonly ios?: BackdropMaterial;
  /** The macOS semantic material name; omitted uses the layer's name from `layers.ts`. */
  readonly macos?: NonNullable<MacOsBackdrop['material']>;
  /** CSS rung blur radius in pixels. */
  readonly blur?: number;
  /** CSS rung backdrop saturation multiplier. */
  readonly saturate?: number;
  /** CSS rung fill opacity per appearance. */
  readonly opacity?: { readonly light: number; readonly dark: number };
  /** Native and CSS tint; omitted lets the system material tint itself and the CSS fill stay untinted. */
  readonly tint?: MaterialTint;
}

/** A material definition in the table. A root material states the platform and CSS fields. */
export type MaterialDefinition = MaterialFields &
  (
    | { readonly extends: string }
    | {
        readonly extends?: undefined;
        readonly ios: BackdropMaterial;
        readonly blur: number;
        readonly saturate: number;
        readonly opacity: { readonly light: number; readonly dark: number };
      }
  );

/** A theme's override of an existing material: top-level fields replace whole. */
export type MaterialOverride = MaterialFields;

/** A resolved material: the table entry with its `name` and theme overrides applied. */
export interface Material extends MaterialFields {
  readonly name: string;
  readonly ios: BackdropMaterial;
  readonly blur: number;
  readonly saturate: number;
  readonly opacity: { readonly light: number; readonly dark: number };
}

/** Merge a material patch onto a base material or override: top-level fields replace one by one. */
export function mergeMaterial<T extends MaterialFields>(
  base: T,
  patch: MaterialOverride,
): T {
  const out: Record<string, unknown> = { ...base } as Record<string, unknown>;
  for (const key of [
    'glass',
    'ios',
    'macos',
    'blur',
    'saturate',
    'opacity',
    'tint',
  ] as const) {
    const value = patch[key];
    if (value !== undefined) out[key] = value;
  }
  return out as T;
}

/**
 * Define a material table. Keys stay literal in the returned type; `extends` names another entry of
 * the same table, and an unknown parent or a cycle throws.
 */
export function defineMaterials<
  const T extends Record<string, MaterialDefinition>,
>(defs: T): { readonly [K in keyof T]: Material } {
  const resolved = new Map<string, Material>();
  const resolving = new Set<string>();

  const resolve = (name: string): Material => {
    const done = resolved.get(name);
    if (done !== undefined) return done;
    const def = defs[name];
    if (def === undefined) throw new Error(`unknown material parent "${name}"`);
    if (resolving.has(name))
      throw new Error(`material "${name}" extends in a cycle`);
    resolving.add(name);

    let base: Material;
    if (def.extends !== undefined) {
      base = resolve(def.extends);
    } else {
      if (def.ios === undefined) {
        throw new Error(`material "${name}" needs ios`);
      }
      if (typeof def.blur !== 'number') {
        throw new Error(`material "${name}" needs blur`);
      }
      if (typeof def.saturate !== 'number') {
        throw new Error(`material "${name}" needs saturate`);
      }
      if (def.opacity === undefined) {
        throw new Error(`material "${name}" needs opacity`);
      }
      base = {
        name,
        ios: def.ios,
        blur: def.blur,
        saturate: def.saturate,
        opacity: def.opacity,
      };
    }
    const merged = mergeMaterial(base, def);
    const out: Material = { ...merged, name };
    resolved.set(name, out);
    resolving.delete(name);
    return out;
  };

  const out: Record<string, Material> = {};
  for (const name of Object.keys(defs)) out[name] = resolve(name);
  return out as { readonly [K in keyof T]: Material };
}

/** The built-in material table. Add an app's own material here. */
export const materials = defineMaterials({
  clear: {
    glass: 'clear',
    ios: 'ultraThin',
    blur: 4,
    saturate: 1.25,
    opacity: { light: 0.5, dark: 0.75 },
  },
  glass: {
    glass: 'regular',
    ios: 'regular',
    blur: 12,
    saturate: 1.33,
    opacity: { light: 0.62, dark: 0.75 },
  },
  mist: {
    glass: 'regular',
    ios: 'chrome',
    tint: {
      light: { fill: 0.452 },
      dark: { fill: 0.484 },
    },
    blur: 18,
    saturate: 1.31,
    opacity: { light: 0.66, dark: 0.75 },
  },
  frosted: {
    glass: 'regular',
    ios: 'thick',
    tint: {
      light: { fill: 0.493 },
      dark: { fill: 0.527 },
    },
    blur: 22,
    saturate: 1.35,
    opacity: { light: 0.74, dark: 0.8 },
  },
  acrylic: {
    ios: 'regular',
    blur: 24,
    saturate: 1.36,
    opacity: { light: 0.7, dark: 0.78 },
  },
  smoked: {
    ios: 'thick',
    macos: 'hudWindow',
    tint: {
      light: { color: 'foreground', alpha: 0.14 },
      dark: { color: 'background', alpha: 0.3 },
    },
    blur: 20,
    saturate: 1.24,
    opacity: { light: 0.63, dark: 0.72 },
  },
  mica: {
    ios: 'thick',
    blur: 36,
    saturate: 1.2,
    opacity: { light: 0.88, dark: 0.92 },
  },
});

/** Every material name in the table. */
export type MaterialName = keyof typeof materials;

/** Whether the table defines `name`. */
export function hasMaterial(name: string): boolean {
  return Object.hasOwn(materials, name);
}

/** The material `name` for `theme`: the entry in `table` plus that theme's override. */
export function materialOf(
  theme: Pick<AppTheme, 'spec'>,
  name: string,
  table: Readonly<Record<string, Material>> = materials,
): Material {
  const base = Object.hasOwn(table, name) ? table[name] : undefined;
  if (base === undefined) throw new Error(`unknown material "${name}"`);
  const override = (
    theme.spec.materials as Record<string, MaterialOverride> | undefined
  )?.[name];
  return override === undefined ? base : mergeMaterial(base, override);
}

/** The effective CSS fill opacity of a material: reading layers and Linux raise it to their floor. */
export function effectiveMaterialOpacity(
  material: Pick<Material, 'opacity'>,
  mode: Mode,
  options: { readonly reading?: boolean; readonly linux?: boolean } = {},
): number {
  let opacity = material.opacity[mode];
  if (options.reading) opacity = Math.max(opacity, MATERIAL_READ_FLOOR[mode]);
  if (options.linux) opacity = Math.max(opacity, MATERIAL_LINUX_FLOOR[mode]);
  return opacity;
}

/** The native and CSS tint of a material in `mode`, or `undefined` when it states none. */
export function tintOf(
  material: Pick<MaterialFields, 'tint'>,
  mode: Mode,
): TintExpr | undefined {
  const tint = material.tint;
  if (tint === undefined) return undefined;
  return typeof tint === 'object' && tint !== null && 'light' in tint
    ? tint[mode]
    : tint;
}
