import type { CSSProperties } from "react";

export type ThemePresetId =
  | "creator-dark"
  | "herbal-editorial"
  | "minimal-light"
  | "glass-midnight";

export type ThemeColors = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  border: string;
};

export type ThemePreset = {
  id: ThemePresetId;
  name: string;
  description: string;
  colors: ThemeColors;
  /** Display font family stack used for headings and the creator name. */
  displayFont: "sans" | "editorial";
  radius: string;
  /** Extra CSS applied to the page backdrop. */
  backdrop: string;
  /** Swatch used in the admin theme picker. */
  swatch: [string, string, string];
};

export const THEME_PRESETS: Record<ThemePresetId, ThemePreset> = {
  "creator-dark": {
    id: "creator-dark",
    name: "Creator Dark",
    description: "Bold, high-contrast, made for reels and link-in-bio.",
    colors: {
      bg: "#151515",
      surface: "#1E1E1E",
      surfaceAlt: "#262626",
      text: "#F5F5F5",
      muted: "#A3A3A3",
      accent: "#F04444",
      accentText: "#FFFFFF",
      border: "#333333",
    },
    displayFont: "sans",
    radius: "20px",
    backdrop:
      "radial-gradient(900px 520px at 50% -12%, rgba(240,68,68,0.22), transparent 62%), radial-gradient(620px 420px at 105% 38%, rgba(240,68,68,0.08), transparent 60%), #151515",
    swatch: ["#151515", "#1E1E1E", "#F04444"],
  },
  "herbal-editorial": {
    id: "herbal-editorial",
    name: "Herbal Editorial",
    description: "Warm paper, deep forest green, quiet luxury.",
    colors: {
      bg: "#F3F0E7",
      surface: "#FFFFFF",
      surfaceAlt: "#EAE5D8",
      text: "#1E2A22",
      muted: "#6B7568",
      accent: "#173D2D",
      accentText: "#F7F4EA",
      border: "#DCD5C4",
    },
    displayFont: "editorial",
    radius: "14px",
    backdrop:
      "radial-gradient(760px 520px at 18% -8%, rgba(23,61,45,0.12), transparent 60%), radial-gradient(680px 480px at 92% 12%, rgba(184,155,94,0.18), transparent 62%), #F3F0E7",
    swatch: ["#F3F0E7", "#173D2D", "#B89B5E"],
  },
  "minimal-light": {
    id: "minimal-light",
    name: "Minimal Light",
    description: "Clean product-first layout with a blue accent.",
    colors: {
      bg: "#FAFAFA",
      surface: "#FFFFFF",
      surfaceAlt: "#F3F4F6",
      text: "#111827",
      muted: "#6B7280",
      accent: "#2563EB",
      accentText: "#FFFFFF",
      border: "#E5E7EB",
    },
    displayFont: "sans",
    radius: "16px",
    backdrop:
      "radial-gradient(820px 520px at 50% -14%, rgba(37,99,235,0.12), transparent 64%), #FAFAFA",
    swatch: ["#FAFAFA", "#111827", "#2563EB"],
  },
  "glass-midnight": {
    id: "glass-midnight",
    name: "Glass Midnight",
    description: "Deep gradient, frosted cards, subtle glow.",
    colors: {
      bg: "#070B18",
      surface: "rgba(255,255,255,0.07)",
      surfaceAlt: "rgba(255,255,255,0.11)",
      text: "#F8FAFC",
      muted: "#A5B0C6",
      accent: "#8B5CF6",
      accentText: "#FFFFFF",
      border: "rgba(255,255,255,0.14)",
    },
    displayFont: "sans",
    radius: "22px",
    backdrop:
      "radial-gradient(900px 620px at 15% -10%, rgba(139,92,246,0.35), transparent 60%), radial-gradient(760px 540px at 88% 8%, rgba(14,165,233,0.28), transparent 62%), radial-gradient(700px 500px at 50% 110%, rgba(236,72,153,0.16), transparent 62%), #070B18",
    swatch: ["#070B18", "#8B5CF6", "#0EA5E9"],
  },
};

export const THEME_PRESET_LIST = Object.values(THEME_PRESETS);

export type CustomTheme = {
  bg?: string;
  surface?: string;
  text?: string;
  accent?: string;
  accentText?: string;
  radius?: string;
  font?: "sans" | "editorial";
};

const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\))$/;
const SAFE_RADIUS = /^\d{1,3}(px|rem|em|%)$/;

function safeColor(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  return SAFE_COLOR.test(trimmed) ? trimmed : fallback;
}

export function resolveTheme(
  presetId: string | null | undefined,
  custom?: CustomTheme | null,
): ThemePreset {
  const base = THEME_PRESETS[(presetId as ThemePresetId) ?? "creator-dark"] ?? THEME_PRESETS["creator-dark"];
  if (!custom) return base;
  return {
    ...base,
    colors: {
      ...base.colors,
      bg: safeColor(custom.bg, base.colors.bg),
      surface: safeColor(custom.surface, base.colors.surface),
      text: safeColor(custom.text, base.colors.text),
      accent: safeColor(custom.accent, base.colors.accent),
      accentText: safeColor(custom.accentText, base.colors.accentText),
    },
    radius: custom.radius && SAFE_RADIUS.test(custom.radius) ? custom.radius : base.radius,
    displayFont: custom.font === "editorial" || custom.font === "sans" ? custom.font : base.displayFont,
  };
}

/** Inline CSS variables consumed by the public page. */
export function themeStyle(theme: ThemePreset): CSSProperties {
  return {
    "--cf-bg": theme.colors.bg,
    "--cf-surface": theme.colors.surface,
    "--cf-surface-alt": theme.colors.surfaceAlt,
    "--cf-text": theme.colors.text,
    "--cf-muted": theme.colors.muted,
    "--cf-accent": theme.colors.accent,
    "--cf-accent-text": theme.colors.accentText,
    "--cf-border": theme.colors.border,
    "--cf-radius": theme.radius,
    "--cf-display":
      theme.displayFont === "editorial"
        ? "var(--font-fraunces), Georgia, 'Times New Roman', serif"
        : "var(--font-inter), ui-sans-serif, system-ui, sans-serif",
    "--cf-body": "var(--font-inter), ui-sans-serif, system-ui, sans-serif",
    background: theme.colors.bg,
    color: theme.colors.text,
  } as CSSProperties;
}
