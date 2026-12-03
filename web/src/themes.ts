import type { CSSProperties } from "react";
import type { ShopStyle } from "./catalog";

export interface StoreTheme {
  value: string;
  label: string;
  description: string;
  colors: {
    bg: string;
    surface: string;
    ink: string;
    muted: string;
    rule: string;
    accent: string;
    accentInk: string;
    soft: string;
  };
  display: "serif" | "sans";
  dark?: boolean;
}

export const themes: StoreTheme[] = [
  {
    value: "costa", label: "Costa", description: "Verde salvia, sereno y natural",
    colors: { bg: "#eef4eb", surface: "#ffffff", ink: "#194e47", muted: "#4a655d", rule: "#c9d8cd", accent: "#194e47", accentInk: "#ffffff", soft: "#dfeadf" },
    display: "serif",
  },
  {
    value: "arena", label: "Arena", description: "Tonos cálidos de terracota",
    colors: { bg: "#f8efe2", surface: "#fffaf3", ink: "#5b3226", muted: "#7a5546", rule: "#e6d2bf", accent: "#b4532a", accentInk: "#ffffff", soft: "#f1e2cf" },
    display: "serif",
  },
  {
    value: "noche", label: "Noche", description: "Oscuro y elegante, con lila",
    colors: { bg: "#16161d", surface: "#21212b", ink: "#ece7ff", muted: "#a59fbf", rule: "#34343f", accent: "#b9a6ff", accentInk: "#16161d", soft: "#2a2a36" },
    display: "sans", dark: true,
  },
  {
    value: "lienzo", label: "Lienzo", description: "Blanco y negro, minimalista",
    colors: { bg: "#ffffff", surface: "#f6f6f5", ink: "#111111", muted: "#6b6b6b", rule: "#e7e5e4", accent: "#111111", accentInk: "#ffffff", soft: "#f1f1ef" },
    display: "sans",
  },
  {
    value: "rosa", label: "Rosa", description: "Fresco y femenino",
    colors: { bg: "#fff3f5", surface: "#ffffff", ink: "#4a1d2b", muted: "#8c5866", rule: "#f6cfd8", accent: "#db2763", accentInk: "#ffffff", soft: "#fde2e8" },
    display: "serif",
  },
  {
    value: "sol", label: "Sol", description: "Amarillo vibrante y alegre",
    colors: { bg: "#fff8e6", surface: "#ffffff", ink: "#33270a", muted: "#7a6634", rule: "#f1dfa8", accent: "#f2a90c", accentInk: "#241a00", soft: "#fdecc0" },
    display: "sans",
  },
  {
    value: "cielo", label: "Cielo", description: "Celeste y azul profundo",
    colors: { bg: "#eff6ff", surface: "#ffffff", ink: "#183758", muted: "#4d6680", rule: "#c8daed", accent: "#245fa3", accentInk: "#ffffff", soft: "#dceafa" },
    display: "sans",
  },
  {
    value: "lavanda", label: "Lavanda", description: "Lila suave y violeta",
    colors: { bg: "#f6f1fb", surface: "#fffcff", ink: "#402c52", muted: "#6c5779", rule: "#ddcfe8", accent: "#714497", accentInk: "#ffffff", soft: "#eadff3" },
    display: "serif",
  },
  {
    value: "bosque", label: "Bosque", description: "Verde oscuro y menta",
    colors: { bg: "#10251f", surface: "#1a322a", ink: "#e8f7eb", muted: "#adc8b7", rule: "#395447", accent: "#a2deb2", accentInk: "#153220", soft: "#254335" },
    display: "sans", dark: true,
  },
];

export function getTheme(value: string | undefined) {
  return themes.find((theme) => theme.value === value) ?? themes[0];
}

export const fontChoices: { value: NonNullable<ShopStyle["font"]>; label: string; family: string; googleSpec?: string }[] = [
  { value: "", label: "Default", family: "" },
  { value: "fraunces", label: "Fraunces", family: '"Fraunces", Georgia, serif', googleSpec: "Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600" },
  { value: "bricolage", label: "Bricolage", family: '"Bricolage Grotesque", Inter, system-ui, sans-serif' },
  { value: "playfair", label: "Playfair", family: '"Playfair Display", Georgia, serif', googleSpec: "Playfair+Display:wght@500;600;700" },
  { value: "dm-sans", label: "DM Sans", family: '"DM Sans", Inter, system-ui, sans-serif', googleSpec: "DM+Sans:wght@500;600;700" },
  { value: "space-grotesk", label: "Space Grotesk", family: '"Space Grotesk", Inter, system-ui, sans-serif', googleSpec: "Space+Grotesk:wght@500;600;700" },
];

export function storeFontStylesheetUrl(theme: string | undefined, style?: ShopStyle): string | null {
  const key = style?.font || (getTheme(theme).display === "serif" ? "fraunces" : "bricolage");
  const spec = fontChoices.find((f) => f.value === key)?.googleSpec;
  return spec ? `https://fonts.googleapis.com/css2?family=${spec}&display=swap` : null;
}

export function relativeLuminance(hex: string) {
  const linear = (start: number) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

export function contrastRatio(hexA: string, hexB: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hexA) || !/^#[0-9a-f]{6}$/i.test(hexB)) return 21;
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function contrastingText(hex: string) {
  const luminance = relativeLuminance(hex);
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? "#000000" : "#ffffff";
}

export function isDarkColor(hex: string) {
  return /^#[0-9a-f]{6}$/i.test(hex) && relativeLuminance(hex) < 0.18;
}

const hexPattern = /^#[0-9a-f]{6}$/i;

export function mixHex(a: string, b: string, amount: number) {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(channel(a, i) * amount + channel(b, i) * (1 - amount)).toString(16).padStart(2, "0")).join("");
}

export const MIN_TEXT_CONTRAST = 4.5;

export function storePalette(value: string | undefined, accentColor?: string, style?: ShopStyle) {
  const { colors } = getTheme(value);
  const pick = (custom: string | undefined, fallback: string) => (custom && hexPattern.test(custom) ? custom.toLowerCase() : fallback);
  const customized = Boolean(style?.bgColor || style?.inkColor || style?.surfaceColor);
  let bg = pick(style?.bgColor, colors.bg);
  let ink = pick(style?.inkColor, colors.ink);
  if (contrastRatio(ink, bg) < MIN_TEXT_CONTRAST) ink = contrastingText(bg);
  const pole = relativeLuminance(ink) < 0.5 ? "#ffffff" : "#000000";
  for (let share = 0.1; share <= 1 && contrastRatio(ink, bg) < 5.5; share += 0.1) bg = mixHex(pole, pick(style?.bgColor, colors.bg), share);
  let surface = pick(style?.surfaceColor, colors.surface);
  if (contrastRatio(ink, surface) < MIN_TEXT_CONTRAST) surface = mixHex(ink, bg, 0.04);
  const soft = customized ? mixHex(ink, bg, 0.09) : colors.soft;
  const rule = customized ? mixHex(ink, bg, 0.18) : colors.rule;
  let muted = customized ? mixHex(ink, bg, 0.65) : colors.muted;
  for (let share = 0.65; share < 1 && Math.min(...[bg, surface, soft].map((c) => contrastRatio(muted, c))) < MIN_TEXT_CONTRAST; share += 0.05) {
    muted = mixHex(ink, bg, Math.min(1, share + 0.05));
  }
  const accent = pick(accentColor, colors.accent);
  const accentInk = accentColor ? contrastingText(accent) : colors.accentInk;
  return { bg, surface, ink, muted, rule, soft, accent, accentInk };
}

export function themeStyle(value: string | undefined, accentColor?: string, style?: ShopStyle): CSSProperties {
  const { display } = getTheme(value);
  const { bg, surface, ink, muted, rule, soft, accent, accentInk } = storePalette(value, accentColor, style);
  const fontChoice = style?.font ? fontChoices.find((f) => f.value === style.font)?.family : undefined;
  const veil = style?.veilOpacity ? `${style.veilOpacity}%` : "82%";
  return {
    "--s-bg": bg,
    "--s-surface": surface,
    "--s-ink": ink,
    "--s-muted": muted,
    "--s-rule": rule,
    "--s-accent": accent,
    "--s-accent-ink": accentInk,
    "--s-soft": soft,
    "--s-display": fontChoice || (display === "serif" ? '"Fraunces", Georgia, serif' : '"Bricolage Grotesque", Inter, system-ui, sans-serif'),
    "--store-veil": `color-mix(in srgb, ${bg} ${veil}, transparent)`,
  } as CSSProperties;
}

export function cardRadiusClass(radius?: ShopStyle["radius"]) {
  if (radius === "sharp") return "rounded-md";
  if (radius === "pill") return "rounded-3xl";
  return "rounded-2xl";
}

export function buttonRadiusClass(radius?: ShopStyle["radius"]) {
  if (radius === "sharp") return "rounded-md";
  if (radius === "soft") return "rounded-xl";
  return "rounded-full";
}

export function cardAspectClass(aspect?: ShopStyle["cardAspect"]) {
  if (aspect === "1/1") return "aspect-square";
  if (aspect === "4/3") return "aspect-[4/3]";
  return "aspect-[4/5]";
}

export function primaryButtonClass(buttonStyle?: ShopStyle["buttonStyle"]) {
  if (buttonStyle === "outline") return "border-2 border-store-accent text-store-ink hover:bg-store-accent hover:text-store-accent-ink";
  if (buttonStyle === "soft") return "bg-store-soft text-store-ink hover:bg-store-accent hover:text-store-accent-ink";
  return "bg-store-accent text-store-accent-ink hover:opacity-90";
}
