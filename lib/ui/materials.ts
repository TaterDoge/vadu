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

/** The WinUI acrylic luminosity opacity per appearance, the default when a material omits `windows`. */
const DEFAULT_WINDOWS: WindowsMaterial = {
  opacity: { light: 0.85, dark: 0.96 },
};

/** The Windows parameters of a material. */
export interface WindowsMaterial {
  readonly opacity: { readonly light: number; readonly dark: number };
}

/** A native tint: one colour for both appearances or one per appearance. */
export type MaterialTint =
  ColorExpr | { readonly light: ColorExpr; readonly dark: ColorExpr };

/** The fields a material definition and a theme override share. */
export interface MaterialFields {
  /** Platforms with Liquid Glass draw system glass; omitted draws no glass. */
  readonly glass?: GlassEffectName;
  /** The iOS `backdropMaterial`, drawn at full strength. */
  readonly ios?: BackdropMaterial;
  /** The macOS semantic material name; omitted uses the layer's name from `layers.ts`. */
  readonly macos?: NonNullable<MacOsBackdrop['material']>;
  /** Windows acrylic parameters; omitted uses the default opacity. */
  readonly windows?: WindowsMaterial;
  /** Native tint; omitted lets the system material tint itself. */
  readonly tint?: MaterialTint;
}

/** A material definition in the table. A root material states `ios`; a child extends one. */
export type MaterialDefinition = MaterialFields &
  (
    | { readonly extends: string }
    | {
        readonly extends?: undefined;
        readonly ios: BackdropMaterial;
      }
  );

/** A theme's override of an existing material: top-level fields replace whole. */
export type MaterialOverride = MaterialFields;

/** A resolved material: the table entry with its `name`, defaults filled and theme overrides applied. */
export interface Material extends MaterialFields {
  readonly name: string;
  readonly ios: BackdropMaterial;
  readonly windows: WindowsMaterial;
}

/** Merge a material patch onto a base material or override: top-level fields replace one by one. */
export function mergeMaterial<T extends MaterialFields>(
  base: T,
  patch: MaterialOverride,
): T {
  const out: Record<string, unknown> = { ...base } as Record<string, unknown>;
  for (const key of ['glass', 'ios', 'macos', 'windows', 'tint'] as const) {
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
      base = {
        name,
        ios: def.ios,
        windows: DEFAULT_WINDOWS,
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
    ios: 'thin',
  },
  regular: {
    ios: 'regular',
  },
  thick: {
    ios: 'thick',
  },
  glass: {
    extends: 'regular',
    glass: 'regular',
  },
  'glass-clear': {
    glass: 'clear',
    ios: 'ultraThin',
  },
  'glass-tinted': {
    glass: 'regular',
    ios: 'regular',
    tint: {
      light: { color: 'card', alpha: 0.336 },
      dark: { color: 'card', alpha: 0.36 },
    },
  },
  'glass-frosted': {
    glass: 'regular',
    ios: 'thick',
    tint: {
      light: { color: 'card', alpha: 0.493 },
      dark: { color: 'card', alpha: 0.527 },
    },
  },
  'glass-bar': {
    glass: 'regular',
    ios: 'chrome',
    tint: {
      light: { color: 'card', alpha: 0.452 },
      dark: { color: 'card', alpha: 0.484 },
    },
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

/** The native tint of a material in `mode`, or `undefined` when it states none. */
export function tintOf(
  material: Pick<MaterialFields, 'tint'>,
  mode: Mode,
): ColorExpr | undefined {
  const tint = material.tint;
  if (tint === undefined) return undefined;
  return typeof tint === 'object' && tint !== null && 'light' in tint
    ? tint[mode]
    : tint;
}
