import { Check, Clock, Copy, ExternalLink, Link2, Package, Sparkles } from "lucide-react";
import { useI18n } from "../i18n";
import type { PanelShop } from "../panel";
import { AffixInput, Field } from "../PanelForm";
import { cleanSlugInput, slugify, uniqueSlug } from "../slug";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useCopied } from "@/lib/useCopied";
import { type StepProps, maxDescription, money, toCents, validMoney } from "./draft";

export const durations = [15, 30, 45, 60, 90, 120];

export function BasicsStep({ draft, set, errors, creating, shop, taken }: StepProps & { creating: boolean; shop: PanelShop; taken: Set<string> }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const suggested = uniqueSlug(slugify(draft.name), taken);
  const existingCategories = Array.from(new Set(shop.products.map((p) => p.category?.trim()).filter((c): c is string => Boolean(c))));
  return (
    <div className="grid gap-6">
      {creating && (
        <div className="grid gap-2">
          <p className="text-sm font-medium">¿Qué vas a publicar?</p>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Tipo">
            {([
              ["product", Package, "Producto", "Algo que vendés y entregás."],
              ["service", Clock, "Servicio", "Con duración; se puede reservar."],
            ] as const).map(([value, Icon, label, text]) => (
              <button
                key={value} type="button" role="radio" aria-checked={draft.kind === value} onClick={() => set({ kind: value })}
                className={cn(
                  "flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition",
                  draft.kind === value ? "border-primary bg-card" : "border-transparent bg-muted/70 hover:border-border",
                )}
              >
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", draft.kind === value ? "bg-primary text-primary-foreground" : "bg-card")}>
                  <Icon className="size-4.5" />
                </span>
                <span className="grid gap-0.5">
                  <span className="text-sm font-semibold">{label}</span>
                  <span className="text-xs text-muted-foreground">{text}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <Field label="Nombre" error={errors.name} counter={{ value: draft.name.length, max: 120 }}>
        <Input
          value={draft.name} maxLength={120} autoFocus className="h-10"
          placeholder={draft.kind === "service" ? "Manicura en gel" : "Lámina Sol de tarde"}
          onChange={(e) => set({ name: e.target.value, ...(!draft.slugEdited && creating ? { slug: uniqueSlug(slugify(e.target.value), taken) } : {}) })}
        />
      </Field>

      <Field
        label="Descripción" optional error={errors.description}
        counter={draft.description.length > maxDescription * 0.8 ? { value: draft.description.length, max: maxDescription } : undefined}
        hint={draft.kind === "service" ? "Contá qué incluye, cómo se prepara el cliente o cualquier detalle útil." : "Materiales, medidas, cuidados o lo que haga especial a tu producto."}
      >
        <Textarea
          value={draft.description} maxLength={maxDescription} rows={4} className="min-h-24 bg-card"
          placeholder={draft.kind === "service" ? "Incluye limado, cutícula y esmalte en gel de larga duración." : "Impresión giclée en papel de algodón de 300 g."}
          onChange={(e) => set({ description: e.target.value })}
        />
      </Field>

      {creating ? (
        <Field
          label="Enlace de la ficha" error={errors.slug}
          hint={draft.slugEdited ? "Se usa en la dirección de la ficha. No se puede cambiar después." : "Se arma solo a partir del nombre. No se puede cambiar después."}
        >
          <AffixInput
            prefix={"/" + shop.slug + "/"} value={draft.slug} maxLength={64} placeholder="mi-producto" inputClassName="font-mono"
            autoCapitalize="none" spellCheck={false}
            onChange={(e) => set({ slug: cleanSlugInput(e.target.value), slugEdited: true })}
            onBlur={() => set({ slug: draft.slug.replace(/-+$/, "") })}
            suffix={draft.name && draft.slug !== suggested ? (
              <Button type="button" variant="secondary" size="xs" className="rounded-full" onClick={() => set({ slug: suggested, slugEdited: false })}>
                <Sparkles /> Sugerir
              </Button>
            ) : draft.slug && !errors.slug ? <Check className="mr-1.5 size-4 text-success" /> : undefined}
          />
        </Field>
      ) : (
        <div className="grid gap-2">
          <p className="text-sm font-medium">Enlace de la ficha</p>
          <CopyLink path={"/tienda/" + shop.slug + "/" + draft.slug} />
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={en ? "Category" : "Categoría"} optional hint={en ? "Groups items in your storefront." : "Agrupa fichas en tu tienda."}>
          <Input
            value={draft.category} maxLength={40} list="shop-categories" className="h-10"
            placeholder={en ? "e.g. Manicure, Combos" : "Ej. Manicura, Promos"}
            onChange={(e) => set({ category: e.target.value })}
          />
        </Field>
        <div className="grid content-start gap-2">
          <span className="text-sm font-medium">{en ? "Badge" : "Etiqueta"} <span className="font-normal text-muted-foreground">({en ? "optional" : "opcional"})</span></span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={en ? "Badge" : "Etiqueta"}>
            {([
              ["", en ? "None" : "Ninguna"],
              ["new", en ? "New" : "Nuevo"],
              ["popular", "Popular"],
              ["sale", en ? "Sale" : "Oferta"],
            ] as const).map(([val, lbl]) => (
              <button
                key={val || "_none"} type="button" role="radio" aria-checked={draft.badge === val}
                onClick={() => set({ badge: val })}
                className={cn(
                  "h-9 rounded-full border px-3 text-xs font-medium transition",
                  draft.badge === val ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground/30",
                )}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>
      <datalist id="shop-categories">
        {existingCategories.map((cat) => <option key={cat} value={cat} />)}
      </datalist>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={draft.kind === "service" ? "Precio" : "Precio base"} error={errors.price} hint={draft.groups.length ? "Las variantes pueden sumar recargos." : undefined}>
          <AffixInput prefix="$" suffix="USD" value={draft.price} inputMode="decimal" placeholder="0.00" inputClassName="font-mono"
            onChange={(e) => set({ price: e.target.value.replace(/[^\d.,]/g, "") })}
            onBlur={() => validMoney(draft.price) && set({ price: money(toCents(draft.price)) })}
          />
        </Field>
        <Field label={en ? "Compare-at price" : "Precio anterior"} optional hint={en ? "Shown crossed out to highlight a discount." : "Se muestra tachado para destacar un descuento."}>
          <AffixInput prefix="$" suffix="USD" value={draft.compareAt} inputMode="decimal" placeholder="0.00" inputClassName="font-mono"
            onChange={(e) => set({ compareAt: e.target.value.replace(/[^\d.,]/g, "") })}
            onBlur={() => draft.compareAt.trim() && validMoney(draft.compareAt) && set({ compareAt: money(toCents(draft.compareAt)) })}
          />
        </Field>
      </div>
      {draft.kind === "service" && (
        <Field label="Duración" error={errors.duration}>
          <AffixInput suffix="min" value={draft.duration} inputMode="numeric" inputClassName="font-mono" onChange={(e) => set({ duration: e.target.value.replace(/\D/g, "").slice(0, 4) })} />
        </Field>
      )}
      {draft.kind === "service" && (
        <div className="-mt-3 flex flex-wrap gap-1.5">
          {durations.map((minutes) => (
            <button
              key={minutes} type="button" onClick={() => set({ duration: String(minutes) })}
              className={cn("h-7 rounded-full border px-3 text-xs font-medium transition", draft.duration === String(minutes) ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-foreground/30")}
            >
              {minutes < 60 ? minutes + " min" : Math.floor(minutes / 60) + " h" + (minutes % 60 ? " " + (minutes % 60) : "")}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function CopyLink({ path }: { path: string }) {
  const [copied, copy] = useCopied();
  return (
    <div className="flex h-10 items-center gap-2 rounded-lg border bg-muted/50 pr-1 pl-3">
      <Link2 className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate font-mono text-sm">{path}</span>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Copiar enlace" onClick={() => void copy(window.location.origin + path)}>
        {copied ? <Check className="text-success" /> : <Copy />}
      </Button>
      <Button asChild variant="ghost" size="icon-sm" aria-label="Abrir ficha">
        <a href={path} target="_blank" rel="noreferrer"><ExternalLink /></a>
      </Button>
    </div>
  );
}
