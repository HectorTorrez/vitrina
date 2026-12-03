import { type ReactNode } from "react";
import { Check, Plus, X } from "lucide-react";
import { type ShopStyle } from "../catalog";
import { useI18n } from "../i18n";
import { Field } from "../PanelForm";
import { PanelImageUpload } from "../PanelImageUpload";
import { contrastRatio, fontChoices, getTheme, themes } from "../themes";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { type ProfileDraft, type SetDraft } from "./draft";
import { DisclosureGroup, PillGroup } from "./controls";

export function ThemePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Tema">
      {themes.map((theme) => {
        const active = theme.value === value;
        return (
          <button
            key={theme.value} type="button" role="radio" aria-checked={active} onClick={() => onChange(theme.value)}
            className={cn(
              "group relative grid min-w-0 grid-cols-1 gap-2 rounded-xl border-2 p-2 text-left transition",
              active ? "border-primary" : "border-transparent bg-muted/60 hover:border-border",
            )}
          >
            <span className="relative grid h-20 min-w-0 grid-cols-1 gap-1.5 overflow-hidden rounded-lg p-2.5" style={{ background: theme.colors.bg, color: theme.colors.ink }}>
              <span className="flex items-center gap-1.5">
                <span className="size-4 rounded-full" style={{ background: theme.colors.accent }} />
                <span className={cn("text-sm leading-none font-medium", theme.display === "serif" ? "font-serif" : "font-display")}>Aa</span>
              </span>
              <span className="grid grid-cols-3 gap-1">
                {[0, 1, 2].map((i) => <span key={i} className="h-7 rounded" style={{ background: theme.colors.soft }} />)}
              </span>
              {active && (
                <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3" strokeWidth={3} />
                </span>
              )}
            </span>
            <span className="min-w-0 px-0.5">
              <span className="block truncate text-sm font-semibold">{theme.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{theme.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export const shopImages = [
  { key: "logoUrl", variant: "logo", label: "Logo", hint: "Cuadrado, se muestra en círculo." },
  { key: "backgroundUrl", variant: "background", label: "Imagen de fondo", hint: "Horizontal, va detrás de tu tienda." },
] as const;

export const accentPresets = ["#194e47", "#b4532a", "#db2763", "#714497", "#245fa3", "#0f766e", "#f2a90c", "#111111"];

export function AppearanceGroup({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      <div className="grid gap-0.5">
        <h4 className="text-sm font-semibold">{title}</h4>
        {text && <p className="text-xs text-muted-foreground">{text}</p>}
      </div>
      {children}
    </div>
  );
}

export function AccentPicker({ theme, value, onChange }: { theme: string; value: string; onChange: (value: string) => void }) {
  const { t } = useI18n();
  const themeAccent = getTheme(theme).colors.accent;
  const current = (value || themeAccent).toLowerCase();
  const custom = Boolean(value) && !accentPresets.includes(current) && current !== themeAccent.toLowerCase();
  const swatch = (active: boolean) => cn(
    "relative grid size-9 shrink-0 place-items-center rounded-full ring-1 ring-black/10 ring-inset transition outline-none",
    "focus-visible:ring-[3px] focus-visible:ring-ring/50",
    active ? "outline-2 outline-offset-2 outline-foreground" : "hover:scale-105",
  );
  return (
    <div className="flex flex-wrap items-center gap-2.5" role="radiogroup" aria-label={t("profile.accent")}>
      <button type="button" role="radio" aria-checked={!value} onClick={() => onChange("")} title={t("profile.fromTheme")}
        className={cn(swatch(!value), "inline-flex h-9 w-auto items-center gap-1 px-3.5 text-xs font-semibold whitespace-nowrap hover:scale-100")}
        style={{ background: themeAccent, color: getTheme(theme).colors.accentInk }}
      >
        {!value && <Check className="size-3.5" strokeWidth={3} />} {t("profile.fromTheme")}
      </button>
      <span className="hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
      {accentPresets.filter((color) => color !== themeAccent.toLowerCase()).map((color) => {
        const active = Boolean(value) && current === color;
        return (
          <button key={color} type="button" role="radio" aria-checked={active} aria-label={color} title={color}
            onClick={() => onChange(color)} className={swatch(active)} style={{ background: color }}
          >
            {active && <Check className="size-4 text-white mix-blend-difference" strokeWidth={3} />}
          </button>
        );
      })}
      <label title={t("profile.pickOtherColor")}
        className={cn(swatch(custom), "cursor-pointer overflow-hidden",
          !custom && "bg-[conic-gradient(from_90deg,#f43f5e,#f59e0b,#84cc16,#06b6d4,#6366f1,#d946ef,#f43f5e)]")}
        style={custom ? { background: current } : undefined}
      >
        {custom ? <Check className="size-4 text-white mix-blend-difference" strokeWidth={3} /> : <Plus className="size-4 text-white drop-shadow" strokeWidth={3} />}
        <input type="color" value={current} onChange={(event) => onChange(event.target.value)} className="sr-only" aria-label={t("profile.pickOtherColor")} />
      </label>
      {value && <span className="font-mono text-xs text-muted-foreground uppercase">{value}</span>}
    </div>
  );
}

export function AppearanceFields({ draft, set, setUploading }: {
  draft: ProfileDraft; set: SetDraft; setUploading: (busy: boolean) => void;
}) {
  const { locale, t } = useI18n();
  const en = locale === "en";
  const baseTheme = getTheme(draft.theme);
  const style = draft.style;
  const setStyle = (patch: Partial<ShopStyle>) => set({ style: { ...style, ...patch } });
  const effBg = style.bgColor || baseTheme.colors.bg;
  const effInk = style.inkColor || baseTheme.colors.ink;
  const lowContrast = Boolean(style.bgColor || style.inkColor) && contrastRatio(effBg, effInk) < 4.5;

  const fontLabel = fontChoices.find((c) => c.value === (style.font || ""))?.label;
  const customColorCount = [style.bgColor, style.surfaceColor, style.inkColor].filter(Boolean).length;
  const typoSummary = [
    style.font ? fontLabel : (en ? "Theme font" : "Fuente del tema"),
    customColorCount > 0 ? (en ? `${customColorCount} custom color${customColorCount > 1 ? "s" : ""}` : `${customColorCount} color${customColorCount > 1 ? "es" : ""} personalizado${customColorCount > 1 ? "s" : ""}`) : (en ? "Theme colors" : "Colores del tema"),
  ].join(" · ");

  const heroLabel = style.heroLayout === "center" ? (en ? "Centered" : "Centrada") : style.heroLayout === "compact" ? (en ? "Compact" : "Compacta") : (en ? "Left" : "Izquierda");
  const catalogLabel = style.catalogLayout === "list" ? (en ? "List" : "Lista") : (en ? "Grid" : "Cuadrícula");
  const radiusLabel = style.radius === "sharp" ? (en ? "Sharp" : "Rectos") : style.radius === "pill" ? (en ? "Rounded" : "Redondos") : (en ? "Soft" : "Suaves");
  const layoutSummary = `${heroLabel} · ${catalogLabel} · ${radiusLabel}`;

  const extrasSummary = [
    style.announcement?.trim() ? `“${style.announcement.trim()}”` : null,
    draft.hideBranding ? (en ? "Vitrina branding hidden" : "Sin marca de Vitrina") : null,
  ].filter(Boolean).join(" · ") || (en ? "Announcement bar & footer branding" : "Barra de anuncio y marca del pie");

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6">
      <AppearanceGroup title={t("profile.theme")} text={t("profile.themeDesc")}>
        <ThemePicker value={draft.theme} onChange={(theme) => set({ theme })} />
      </AppearanceGroup>

      <AppearanceGroup title={t("profile.accent")} text={t("profile.accentDesc")}>
        <AccentPicker theme={draft.theme} value={draft.accentColor} onChange={(accentColor) => set({ accentColor })} />
      </AppearanceGroup>

      <AppearanceGroup title={t("profile.images")} text={t("profile.imagesDesc")}>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4">
          {shopImages.map(({ key, variant, label, hint }) => (
            <div key={key} className="grid min-w-0 content-start gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium">{variant === "logo" ? t("profile.logo") : t("profile.background")}</span>
                <span className="min-w-0 truncate text-xs text-muted-foreground">{variant === "logo" ? t("profile.logoHint") : t("profile.backgroundHint")}</span>
              </div>
              <PanelImageUpload
                label={label} value={draft[key]} variant={variant}
                onChange={(value) => set({ [key]: value })} onBusyChange={setUploading}
              />
            </div>
          ))}
        </div>
        {draft.backgroundUrl && (
          <div className="grid gap-1.5 rounded-xl border bg-card p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{en ? "Background overlay opacity" : "Opacidad del velo sobre el fondo"}</span>
              <span className="font-mono text-muted-foreground">{style.veilOpacity || 82}%</span>
            </div>
            <input
              type="range" min={40} max={95} step={1} value={style.veilOpacity || 82}
              onChange={(e) => setStyle({ veilOpacity: Number(e.target.value) })}
              className="w-full accent-primary"
            />
          </div>
        )}
      </AppearanceGroup>

      <div className="grid gap-2.5 border-t pt-5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {en ? "Fine-tune style" : "Ajustes avanzados"}
        </p>

        <DisclosureGroup
          title={en ? "Typography & custom colors" : "Tipografía y colores"}
          summary={typoSummary}
          badge={lowContrast ? (en ? "Low contrast" : "Poco contraste") : undefined}
          forceOpen={lowContrast}
        >
          <AppearanceGroup
            title={en ? "Heading font" : "Tipografía de títulos"}
            text={en ? "Font for your shop name and section titles." : "Fuente para tu nombre y secciones."}
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label={en ? "Typography" : "Tipografía"}>
              {fontChoices.map((choice) => {
                const active = (style.font || "") === choice.value;
                return (
                  <button
                    key={choice.value || "default"} type="button" role="radio" aria-checked={active}
                    onClick={() => setStyle({ font: choice.value })}
                    className={cn(
                      "flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition",
                      active ? "border-primary bg-primary/5 font-semibold" : "border-border bg-card hover:border-foreground/30",
                    )}
                  >
                    <span className="min-w-0 truncate" style={choice.family ? { fontFamily: choice.family } : undefined}>
                      {choice.value === "" ? (en ? "Theme default" : "Del tema") : choice.label}
                    </span>
                    {active && <Check className="size-3.5 shrink-0 text-primary" strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
          </AppearanceGroup>

          <AppearanceGroup
            title={en ? "Custom colors" : "Colores personalizados"}
            text={en ? "Optional overrides on top of the selected theme." : "Ajustes opcionales sobre el tema elegido."}
          >
            <div className="grid gap-2.5 sm:grid-cols-3">
              {([
                ["bgColor", en ? "Background" : "Fondo", baseTheme.colors.bg],
                ["surfaceColor", en ? "Cards" : "Tarjetas", baseTheme.colors.surface],
                ["inkColor", en ? "Text" : "Texto", baseTheme.colors.ink],
              ] as const).map(([key, label, fallback]) => {
                const current = style[key] || "";
                return (
                  <div key={key} className="flex items-center justify-between gap-2 rounded-xl border bg-background/60 px-3 py-2">
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <span className="relative size-7 shrink-0 overflow-hidden rounded-full ring-1 ring-black/15" style={{ background: current || fallback }}>
                        <input
                          type="color" value={current || fallback} aria-label={label}
                          onChange={(e) => setStyle({ [key]: e.target.value })}
                          className="absolute inset-0 cursor-pointer opacity-0"
                        />
                      </span>
                      <span className="grid">
                        <span className="text-xs font-medium">{label}</span>
                        <span className="font-mono text-[11px] text-muted-foreground uppercase">{current || (en ? "Theme" : "Tema")}</span>
                      </span>
                    </label>
                    {current && (
                      <button type="button" onClick={() => setStyle({ [key]: "" })} aria-label="Reset" className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                        <X className="size-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {lowContrast && (
              <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {en
                  ? "Low contrast between background and text. Consider darkening or lightening one of them for readability."
                  : "Poco contraste entre el fondo y el texto. Considerá oscurecer o aclarar uno para facilitar la lectura."}
              </p>
            )}
          </AppearanceGroup>
        </DisclosureGroup>

        <DisclosureGroup
          title={en ? "Layout & shape" : "Diseño y forma"}
          summary={layoutSummary}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{en ? "Header layout" : "Portada"}</span>
              <PillGroup
                label={en ? "Header layout" : "Portada"}
                value={style.heroLayout || ""}
                onChange={(heroLayout) => setStyle({ heroLayout })}
                options={[
                  { value: "", label: en ? "Left" : "Izquierda" },
                  { value: "center", label: en ? "Centered" : "Centrada" },
                  { value: "compact", label: en ? "Compact" : "Compacta" },
                ]}
              />
            </div>
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{en ? "Catalog view" : "Catálogo"}</span>
              <PillGroup
                label={en ? "Catalog view" : "Catálogo"}
                value={style.catalogLayout || ""}
                onChange={(catalogLayout) => setStyle({ catalogLayout })}
                options={[
                  { value: "", label: en ? "Grid" : "Cuadrícula" },
                  { value: "list", label: en ? "List" : "Lista" },
                ]}
              />
            </div>
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{en ? "Corners" : "Bordes"}</span>
              <PillGroup
                label={en ? "Corners" : "Bordes"}
                value={style.radius || ""}
                onChange={(radius) => setStyle({ radius })}
                options={[
                  { value: "sharp", label: en ? "Sharp" : "Rectos" },
                  { value: "", label: en ? "Soft" : "Suaves" },
                  { value: "pill", label: en ? "Rounded" : "Redondos" },
                ]}
              />
            </div>
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{en ? "Buttons" : "Botones"}</span>
              <PillGroup
                label={en ? "Buttons" : "Botones"}
                value={style.buttonStyle || ""}
                onChange={(buttonStyle) => setStyle({ buttonStyle })}
                options={[
                  { value: "", label: en ? "Solid" : "Sólido" },
                  { value: "outline", label: en ? "Outline" : "Contorno" },
                  { value: "soft", label: en ? "Soft" : "Suave" },
                ]}
              />
            </div>
            {style.catalogLayout !== "list" && (
              <div className="grid gap-1.5 sm:col-span-2">
                <span className="text-xs font-medium text-muted-foreground">{en ? "Card image ratio" : "Proporción de fotos"}</span>
                <PillGroup
                  label={en ? "Card image ratio" : "Proporción de fotos"}
                  value={style.cardAspect || ""}
                  onChange={(cardAspect) => setStyle({ cardAspect })}
                  options={[
                    { value: "", label: en ? "Portrait (4:5)" : "Vertical (4:5)" },
                    { value: "1/1", label: en ? "Square (1:1)" : "Cuadrada (1:1)" },
                    { value: "4/3", label: en ? "Landscape (4:3)" : "Horizontal (4:3)" },
                  ]}
                />
              </div>
            )}
          </div>
        </DisclosureGroup>

        <DisclosureGroup
          title={en ? "Announcement & branding" : "Anuncio y marca"}
          summary={extrasSummary}
          badge={style.announcement?.trim() ? (en ? "Active" : "Activa") : undefined}
        >
          <Field
            label={en ? "Announcement bar" : "Barra de anuncio"}
            optional
            hint={en ? "Optional banner at the top of your storefront." : "Franja opcional en la parte superior de tu tienda."}
            counter={{ value: (style.announcement ?? "").length, max: 140 }}
          >
            <Input
              value={style.announcement ?? ""} maxLength={140} className="h-10"
              placeholder={en ? "Free shipping on orders over $30" : "Envío gratis en pedidos mayores a $30"}
              onChange={(e) => setStyle({ announcement: e.target.value })}
            />
          </Field>

          <div className="flex items-center justify-between gap-4 rounded-xl border bg-muted/30 px-3.5 py-3">
            <div className="grid gap-0.5">
              <span className="text-sm font-medium">
                {en ? "Hide Vitrina branding" : "Quitar marca de Vitrina"}
              </span>
              <span className="text-xs text-muted-foreground">
                {en ? "Only your shop name will appear in the storefront footer." : "Solo se mostrará el nombre de tu tienda en el pie."}
              </span>
            </div>
            <Switch
              checked={draft.hideBranding}
              onCheckedChange={(hideBranding) => set({ hideBranding })}
            />
          </div>
        </DisclosureGroup>
      </div>
    </div>
  );
}
