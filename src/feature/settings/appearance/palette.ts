/** 强调色覆盖主色时的调色板：深浅各一套，默认色沿用所选风格自己的主色。 */
export const accentPalettes = {
  light: {
    blue: 'oklch(0.546 0.245 262.881)',
    emerald: 'oklch(0.596 0.145 163.225)',
    amber: 'oklch(0.666 0.179 58.318)',
    rose: 'oklch(0.586 0.253 17.585)',
    violet: 'oklch(0.541 0.281 293.009)',
    foreground: 'oklch(0.985 0 0)',
  },
  dark: {
    blue: 'oklch(0.623 0.214 259.815)',
    emerald: 'oklch(0.696 0.17 162.48)',
    amber: 'oklch(0.769 0.188 70.08)',
    rose: 'oklch(0.702 0.194 13.428)',
    violet: 'oklch(0.702 0.183 293.541)',
    foreground: 'oklch(0.145 0 0)',
  },
} as const;

/** 琥珀色在两种显示模式下都够浅，前景固定用深色。 */
export const amberForeground = 'oklch(0.145 0 0)';
