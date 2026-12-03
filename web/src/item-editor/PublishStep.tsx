import { price, type Product } from "../catalog";
import type { PanelShop } from "../panel";
import { Field } from "../PanelForm";
import { ProductCard, StoreFrame } from "../store/StoreParts";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { type StepProps, fromDraft, toCents } from "./draft";

export function PublishStep({ draft, set, shop }: Omit<StepProps, "errors"> & { shop: PanelShop }) {
  const preview: Product = { ...fromDraft(draft), artwork: "" };
  return (
    <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-start">
      <div className="grid gap-3">
        <ToggleRow
          title="Disponible" checked={draft.available} onChange={(available) => set({ available })}
          text={draft.available ? "Los clientes pueden pedirla o reservarla." : "Se muestra en el catálogo como “No disponible”."}
        />
        {draft.kind === "product" && (
          <div className="grid gap-3 rounded-xl border bg-card p-4">
            <label className="flex cursor-pointer items-start justify-between gap-4">
              <span className="grid gap-0.5">
                <span className="font-medium">Controlar stock</span>
                <span className="text-sm text-muted-foreground">
                  {draft.trackStock
                    ? "Muestra avisos de pocas unidades y descuenta al confirmar pedidos."
                    : "Sin límite de unidades. Activá esta opción si tenés stock limitado."}
                </span>
              </span>
              <Switch checked={draft.trackStock} onCheckedChange={(trackStock) => set({ trackStock })} />
            </label>
            {draft.trackStock && (
              <Field label="Unidades disponibles" hint="Al llegar a 0 se muestra como agotado automáticamente.">
                <Input
                  type="number"
                  min={0}
                  max={999999}
                  step={1}
                  value={draft.stock}
                  onChange={(e) => set({ stock: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                  className="h-10 max-w-36 font-mono"
                />
              </Field>
            )}
          </div>
        )}
        <ToggleRow
          title="Visible en la tienda" checked={!draft.hidden} onChange={(visible) => set({ hidden: !visible })}
          text={draft.hidden ? "Oculta: no aparece en el catálogo y su enlace no abre." : "Aparece en el catálogo y se puede compartir."}
        />
        <div className="mt-2 grid gap-2 rounded-xl bg-muted/60 p-4 text-sm">
          <p className="font-medium">Resumen</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-muted-foreground [&_dd]:text-right [&_dd]:text-foreground">
            <dt>Tipo</dt><dd>{draft.kind === "service" ? "Servicio · " + draft.duration + " min" : "Producto"}</dd>
            <dt>Precio</dt><dd className="font-mono">{price(toCents(draft.price), "es", shop.currency)}</dd>
            {draft.kind === "product" && (
              <>
                <dt>Stock</dt><dd className="font-mono">{draft.trackStock ? `${Number(draft.stock || 0)} u.` : "Sin límite"}</dd>
              </>
            )}
            <dt>Fotos</dt><dd>{(draft.imageUrl ? 1 : 0) + draft.gallery.length || "Ninguna"}</dd>
            <dt>Variantes</dt><dd>{draft.groups.length ? draft.groups.map((group) => group.name || "—").join(", ") : "Ninguna"}</dd>
            <dt>Enlace</dt><dd className="truncate font-mono">/{draft.slug}</dd>
          </dl>
        </div>
      </div>
      <div className="grid gap-2">
        <p className="text-sm font-medium">Así se verá</p>
        <StoreFrame theme={shop.theme} accentColor={shop.accentColor} className="rounded-2xl p-3">
          <ProductCard product={preview} />
        </StoreFrame>
      </div>
    </div>
  );
}

export function ToggleRow({ title, text, checked, onChange }: { title: string; text: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border bg-card p-4">
      <span className="grid gap-0.5">
        <span className="font-medium">{title}</span>
        <span className="text-sm text-muted-foreground">{text}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
