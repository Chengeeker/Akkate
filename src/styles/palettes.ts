export type PaletteId = "sage" | "blue" | "teal" | "orange" | "neutral" | "purple" | "custom";

export interface M3RoleSet {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  surface: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  inverseSurface: string;
  onInverseSurface: string;
  inversePrimary: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
}

export interface PalettePreset {
  id: Exclude<PaletteId, "custom">;
  name: string;
  swatches: [string, string, string, string, string];
  light: M3RoleSet;
  dark: M3RoleSet;
}

function parseRoles(csv: string): M3RoleSet {
  const c = csv.split(",").map((h) => `#${h.trim()}`);
  return {
    primary: c[0],
    onPrimary: c[1],
    primaryContainer: c[2],
    onPrimaryContainer: c[3],
    secondary: c[4],
    onSecondary: c[5],
    secondaryContainer: c[6],
    onSecondaryContainer: c[7],
    tertiary: c[8],
    onTertiary: c[9],
    tertiaryContainer: c[10],
    onTertiaryContainer: c[11],
    error: c[12],
    onError: c[13],
    errorContainer: c[14],
    onErrorContainer: c[15],
    surface: c[16],
    onSurface: c[17],
    onSurfaceVariant: c[18],
    outline: c[19],
    outlineVariant: c[20],
    inverseSurface: c[21],
    onInverseSurface: c[22],
    inversePrimary: c[23],
    // indices 24..28 are SurfaceTint, Shadow, Scrim, SurfaceDim, SurfaceBright
    surfaceContainerLowest: c[29],
    surfaceContainerLow: c[30],
    surfaceContainer: c[31],
    surfaceContainerHigh: c[32],
    surfaceContainerHighest: c[33],
  };
}

// Exact Hinge M3 palettes from D:\App\Hinge\windows\Hinge.App\ThemeBrushes.cs
export const HINGE_PALETTES: PalettePreset[] = [
  {
    id: "sage",
    name: "鼠尾草绿",
    swatches: ["#3E6837", "#BEF0B2", "#F2F5EB", "#C2C8BC", "#42493F"],
    light: parseRoles(
      "3E6837,FFFFFF,BEF0B2,265022,53634E,FFFFFF,D6E8CD,3C4B37,386569,FFFFFF,BCEBEF,1E4D51,BA1A1A,FFFFFF,FFDAD6,93000A,F7FBF1,191D17,42493F,73796E,C2C8BC,2E322B,EFF2E8,A3D397,3E6837,000000,000000,D8DBD2,F7FBF1,FFFFFF,F2F5EB,ECEFE5,E6E9E0,E0E4DA"
    ),
    dark: parseRoles(
      "A3D397,0E380D,265022,BEF0B2,BACCB2,263422,3C4B37,D6E8CD,A0CFD3,00363A,1E4D51,BCEBEF,FFB4AB,690005,93000A,FFDAD6,111215,E0E4DA,C2C8BC,8C9388,42493F,E0E4DA,2E322B,3E6837,A3D397,000000,000000,11140F,363A34,0B0F0A,191D17,202125,272B25,323630"
    ),
  },
  {
    id: "blue",
    name: "海蓝",
    swatches: ["#39608F", "#D3E4FF", "#F2F3FA", "#C3C6CF", "#43474E"],
    light: parseRoles(
      "39608F,FFFFFF,D3E4FF,1E4876,545F70,FFFFFF,D8E3F8,3C4758,6C5677,FFFFFF,F5D9FF,543F5E,BA1A1A,FFFFFF,FFDAD6,93000A,F8F9FF,191C20,43474E,73777F,C3C6CF,2E3035,EFF0F7,A3C9FE,39608F,000000,000000,D8DAE0,F8F9FF,FFFFFF,F2F3FA,ECEDF4,E7E8EE,E1E2E8"
    ),
    dark: parseRoles(
      "A3C9FE,00315B,1E4876,D3E4FF,BCC7DB,263141,3C4758,D8E3F8,D8BDE3,3C2947,543F5E,F5D9FF,FFB4AB,690005,93000A,FFDAD6,111215,E1E2E8,C3C6CF,8D9199,43474E,E1E2E8,2E3035,39608F,A3C9FE,000000,000000,111418,37393E,0C0E13,191C20,202125,272A2F,32353A"
    ),
  },
  {
    id: "teal",
    name: "青绿",
    swatches: ["#006A60", "#9EF2E4", "#EFF5F2", "#BEC9C6", "#3F4947"],
    light: parseRoles(
      "006A60,FFFFFF,9EF2E4,005048,4A635F,FFFFFF,CCE8E2,334B47,466179,FFFFFF,CCE5FF,2D4961,BA1A1A,FFFFFF,FFDAD6,93000A,F4FBF8,161D1B,3F4947,6F7977,BEC9C6,2B3230,ECF2EF,82D5C8,006A60,000000,000000,D5DBD9,F4FBF8,FFFFFF,EFF5F2,E9EFED,E3EAE7,DDE4E1"
    ),
    dark: parseRoles(
      "82D5C8,003731,005048,9EF2E4,B1CCC6,1C3531,334B47,CCE8E2,ADCAE6,153349,2D4961,CCE5FF,FFB4AB,690005,93000A,FFDAD6,111215,DDE4E1,BEC9C6,899390,3F4947,DDE4E1,2B3230,006A60,82D5C8,000000,000000,0E1513,343B39,090F0E,161D1B,202125,252B2A,303635"
    ),
  },
  {
    id: "orange",
    name: "暖橙",
    swatches: ["#855318", "#FFDCBE", "#FFF1E7", "#D5C3B5", "#51453A"],
    light: parseRoles(
      "855318,FFFFFF,FFDCBE,693C00,725A42,FFFFFF,FEDCBE,59422C,58633A,FFFFFF,DBE8B5,404B25,BA1A1A,FFFFFF,FFDAD6,93000A,FFF8F5,211A14,51453A,837468,D5C3B5,372F28,FDEEE3,FDB975,855318,000000,000000,E6D7CD,FFF8F5,FFFFFF,FFF1E7,FAEBE0,F4E5DB,EFE0D5"
    ),
    dark: parseRoles(
      "FDB975,4A2800,693C00,FFDCBE,E1C1A4,402C18,59422C,FEDCBE,BFCC9A,2A3410,404B25,DBE8B5,FFB4AB,690005,93000A,FFDAD6,111215,EFE0D5,D5C3B5,9D8E81,51453A,EFE0D5,372F28,855318,FDB975,000000,000000,19120C,403830,130D07,211A14,202125,302822,3C332C"
    ),
  },
  {
    id: "neutral",
    name: "中性灰",
    swatches: ["#516164", "#D4E6E9", "#F4F3F3", "#C7C6C6", "#464747"],
    light: parseRoles(
      "516164,FFFFFF,D4E6E9,39494C,576062,FFFFFF,DBE4E6,3F484A,4A6267,FFFFFF,CDE7EC,334B4F,BA1A1A,FFFFFF,FFDAD6,93000A,FAF9F9,1B1C1C,464747,777777,C7C6C6,2F3031,F2F0F0,B8CACD,516164,000000,000000,DBDAD9,FAF9F9,FFFFFF,F4F3F3,EFEDED,E9E8E8,E3E2E2"
    ),
    dark: parseRoles(
      "B8CACD,233336,39494C,D4E6E9,BFC8CA,293234,3F484A,DBE4E6,B1CBD0,1C3438,334B4F,CDE7EC,FFB4AB,690005,93000A,FFDAD6,111215,E3E2E2,C7C6C6,919191,464747,E3E2E2,2F3031,516164,B8CACD,000000,000000,121414,383939,0D0E0F,1B1C1C,202125,292A2A,343535"
    ),
  },
  {
    id: "purple",
    name: "紫色",
    swatches: ["#6750A4", "#EADDFF", "#F7F2FA", "#CAC4D0", "#49454F"],
    light: parseRoles(
      "6750A4,FFFFFF,EADDFF,21005D,625B71,FFFFFF,E8DEF8,4A4458,7E5260,FFFFFF,FFD9E3,633B48,B3261E,FFFFFF,F9DEDC,410E0B,FEF7FF,1D1B20,49454F,79747E,CAC4D0,322F35,F5EFF7,D0BCFF,65558F,000000,000000,DED8E0,FDF7FF,FFFFFF,F7F2FA,F3EDF7,ECE6F0,E6E0E9"
    ),
    dark: parseRoles(
      "CFBDFE,36275D,4D3D75,E9DDFF,CBC2DB,332D41,4A4458,E8DEF8,EFB8C8,4A2532,633B48,FFD9E3,FFB4AB,690005,93000A,FFDAD6,111215,E6E0E9,CAC4CF,948F99,49454E,E6E0E9,322F35,65558F,CFBDFE,000000,000000,141218,3B383E,0F0D13,1D1B20,202125,2B292F,36343A"
    ),
  },
];

function hexToHsl(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const safe = /^[0-9a-fA-F]{6}$/.test(clean) ? clean : "3E6837";
  const r = parseInt(safe.slice(0, 2), 16) / 255;
  const g = parseInt(safe.slice(2, 4), 16) / 255;
  const b = parseInt(safe.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(1, s));
  const ll = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0, g = 0, b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function generateCustomPalette(seedHex: string): {
  light: M3RoleSet;
  dark: M3RoleSet;
  swatches: [string, string, string, string, string];
} {
  const [h, s] = hexToHsl(seedHex);
  const ps = Math.max(0.28, Math.min(0.68, s));
  const ns = Math.min(0.12, ps * 0.2);

  const light: M3RoleSet = {
    primary: hslToHex(h, ps, 0.36),
    onPrimary: "#FFFFFF",
    primaryContainer: hslToHex(h, Math.min(0.75, ps + 0.08), 0.87),
    onPrimaryContainer: hslToHex(h, Math.min(0.72, ps), 0.16),
    secondary: hslToHex(h, Math.max(0.12, ps * 0.38), 0.38),
    onSecondary: "#FFFFFF",
    secondaryContainer: hslToHex(h, Math.max(0.16, ps * 0.42), 0.88),
    onSecondaryContainer: hslToHex(h, Math.max(0.16, ps * 0.4), 0.2),
    tertiary: hslToHex(h + 45, Math.max(0.22, ps * 0.6), 0.38),
    onTertiary: "#FFFFFF",
    tertiaryContainer: hslToHex(h + 45, Math.max(0.26, ps * 0.65), 0.88),
    onTertiaryContainer: hslToHex(h + 45, Math.max(0.24, ps * 0.6), 0.18),
    error: "#BA1A1A",
    onError: "#FFFFFF",
    errorContainer: "#FFDAD6",
    onErrorContainer: "#93000A",
    surface: hslToHex(h, ns, 0.975),
    onSurface: hslToHex(h, ns, 0.11),
    onSurfaceVariant: hslToHex(h, ns * 1.1, 0.28),
    outline: hslToHex(h, ns, 0.46),
    outlineVariant: hslToHex(h, ns, 0.78),
    inverseSurface: hslToHex(h, ns, 0.2),
    onInverseSurface: hslToHex(h, ns, 0.94),
    inversePrimary: hslToHex(h, ps, 0.78),
    surfaceContainerLowest: "#FFFFFF",
    surfaceContainerLow: hslToHex(h, ns, 0.955),
    surfaceContainer: hslToHex(h, ns, 0.93),
    surfaceContainerHigh: hslToHex(h, ns, 0.905),
    surfaceContainerHighest: hslToHex(h, ns, 0.88),
  };

  const dark: M3RoleSet = {
    primary: hslToHex(h, Math.min(0.68, ps + 0.05), 0.76),
    onPrimary: hslToHex(h, Math.min(0.7, ps), 0.16),
    primaryContainer: hslToHex(h, Math.min(0.62, ps), 0.25),
    onPrimaryContainer: hslToHex(h, Math.min(0.75, ps + 0.08), 0.88),
    secondary: hslToHex(h, Math.max(0.14, ps * 0.38), 0.76),
    onSecondary: hslToHex(h, Math.max(0.14, ps * 0.38), 0.18),
    secondaryContainer: hslToHex(h, Math.max(0.16, ps * 0.42), 0.26),
    onSecondaryContainer: hslToHex(h, Math.max(0.18, ps * 0.42), 0.86),
    tertiary: hslToHex(h + 45, Math.max(0.22, ps * 0.6), 0.76),
    onTertiary: hslToHex(h + 45, Math.max(0.22, ps * 0.6), 0.16),
    tertiaryContainer: hslToHex(h + 45, Math.max(0.22, ps * 0.6), 0.25),
    onTertiaryContainer: hslToHex(h + 45, Math.max(0.26, ps * 0.65), 0.88),
    error: "#FFB4AB",
    onError: "#690005",
    errorContainer: "#93000A",
    onErrorContainer: "#FFDAD6",
    surface: "#111215",
    onSurface: hslToHex(h, ns * 0.8, 0.9),
    onSurfaceVariant: hslToHex(h, ns * 0.9, 0.76),
    outline: hslToHex(h, ns * 0.8, 0.56),
    outlineVariant: hslToHex(h, ns * 0.9, 0.28),
    inverseSurface: hslToHex(h, ns * 0.8, 0.9),
    onInverseSurface: hslToHex(h, ns, 0.2),
    inversePrimary: hslToHex(h, ps, 0.36),
    surfaceContainerLowest: hslToHex(h, ns * 0.7, 0.06),
    surfaceContainerLow: hslToHex(h, ns * 0.8, 0.11),
    surfaceContainer: "#202125",
    surfaceContainerHigh: hslToHex(h, ns * 0.8, 0.17),
    surfaceContainerHighest: hslToHex(h, ns * 0.8, 0.21),
  };

  return {
    light,
    dark,
    swatches: [
      light.primary,
      light.primaryContainer,
      light.surfaceContainerLow,
      light.outlineVariant,
      light.onSurfaceVariant,
    ],
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const c = hex.replace("#", "");
  const r = parseInt(c.slice(0, 2), 16) || 0;
  const g = parseInt(c.slice(2, 4), 16) || 0;
  const b = parseInt(c.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyThemePalette(
  paletteId: string,
  customSeedHex: string,
  mode: "light" | "dark"
): void {
  const preset = HINGE_PALETTES.find((p) => p.id === paletteId);
  const roles =
    paletteId === "custom"
      ? generateCustomPalette(customSeedHex)[mode]
      : (preset ?? HINGE_PALETTES[0])[mode];

  const root = document.documentElement.style;
  root.setProperty("--md-primary", roles.primary);
  root.setProperty("--md-on-primary", roles.onPrimary);
  root.setProperty("--md-primary-container", roles.primaryContainer);
  root.setProperty("--md-on-primary-container", roles.onPrimaryContainer);
  root.setProperty("--md-secondary", roles.secondary);
  root.setProperty("--md-on-secondary", roles.onSecondary);
  root.setProperty("--md-secondary-container", roles.secondaryContainer);
  root.setProperty("--md-on-secondary-container", roles.onSecondaryContainer);
  root.setProperty("--md-tertiary", roles.tertiary);
  root.setProperty("--md-on-tertiary", roles.onTertiary);
  root.setProperty("--md-tertiary-container", roles.tertiaryContainer);
  root.setProperty("--md-on-tertiary-container", roles.onTertiaryContainer);
  root.setProperty("--md-error", roles.error);
  root.setProperty("--md-on-error", roles.onError);
  root.setProperty("--md-error-container", roles.errorContainer);
  root.setProperty("--md-on-error-container", roles.onErrorContainer);
  root.setProperty("--md-surface", roles.surface);
  root.setProperty("--md-on-surface", roles.onSurface);
  root.setProperty("--md-on-surface-variant", roles.onSurfaceVariant);
  root.setProperty("--md-outline", roles.outline);
  root.setProperty("--md-outline-variant", roles.outlineVariant);
  root.setProperty("--md-inverse-surface", roles.inverseSurface);
  root.setProperty("--md-on-inverse-surface", roles.onInverseSurface);
  root.setProperty("--md-inverse-primary", roles.inversePrimary);
  root.setProperty("--md-surface-container-lowest", roles.surfaceContainerLowest);
  root.setProperty("--md-surface-container-low", roles.surfaceContainerLow);
  root.setProperty("--md-surface-container", roles.surfaceContainer);
  root.setProperty("--md-surface-container-high", roles.surfaceContainerHigh);
  root.setProperty("--md-surface-container-highest", roles.surfaceContainerHighest);
  root.setProperty("--md-state-hover", hexToRgba(roles.onSurface, 0.08));
  root.setProperty("--md-state-pressed", hexToRgba(roles.onSurface, 0.12));
  root.setProperty("--md-card-outline", hexToRgba(roles.outlineVariant, 0.25));
  root.setProperty("--md-divider", hexToRgba(roles.outlineVariant, 0.3));
}
