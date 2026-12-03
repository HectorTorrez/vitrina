import { BellRing, Eye, EyeOff, MessageSquareQuote, Star } from "lucide-react";
import { useI18n } from "./i18n";
import type { PanelShop } from "./panel";
import { FormSection, SectionHead, usePanelAction } from "./PanelForm";
import { formatRating } from "./reviews";
import { Stars } from "./Stars";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PanelReviews({ shop }: { shop: PanelShop }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const { run, pending } = usePanelAction();
  const reviews = shop.reviews ?? [];
  const visible = reviews.filter((r) => !r.hidden);
  const average = visible.length ? visible.reduce((sum, r) => sum + r.rating, 0) / visible.length : 0;
  const names = new Map(shop.products.map((p) => [p.slug, p.name]));
  const waiting = Object.entries(shop.waitlist ?? {}).filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]);

  function toggle(id: number, hidden: boolean) {
    void run(
      { action: "visibilidad-resena", shopSlug: shop.slug, reviewId: id, reviewHidden: hidden },
      hidden ? (en ? "Review hidden from your shop" : "Opinión oculta en tu tienda") : (en ? "Review visible again" : "Opinión visible otra vez"),
    );
  }

  return (
    <div className="grid gap-6">
      <SectionHead
        label={en ? "Reviews" : "Opiniones"}
        title={en ? "What your customers say" : "Lo que dicen tus clientes"}
        text={en
          ? "Customers can review from their booking link after the appointment, and from their order link once you mark it delivered."
          : "Tus clientes pueden opinar desde el enlace de su cita cuando termina, y desde el de su pedido cuando lo marcás como entregado."}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1 rounded-2xl border bg-card p-4">
          <span className="text-xs text-muted-foreground">{en ? "Average" : "Promedio"}</span>
          <span className="flex items-center gap-2 font-display text-2xl font-bold">
            {visible.length ? formatRating(average, locale) : "—"}
            {visible.length > 0 && <Stars value={average} className="text-base text-amber-500" />}
          </span>
        </div>
        <div className="grid gap-1 rounded-2xl border bg-card p-4">
          <span className="text-xs text-muted-foreground">{en ? "Published" : "Publicadas"}</span>
          <span className="font-display text-2xl font-bold">{visible.length}</span>
        </div>
        <div className="grid gap-1 rounded-2xl border bg-card p-4">
          <span className="text-xs text-muted-foreground">{en ? "Waiting for a notice" : "Esperando aviso"}</span>
          <span className="font-display text-2xl font-bold">{waiting.reduce((sum, [, n]) => sum + n, 0)}</span>
        </div>
      </div>

      <FormSection
        title={en ? "Reviews" : "Opiniones"}
        text={en ? "Hidden reviews don't appear in your shop or its rating." : "Las opiniones ocultas no aparecen en tu tienda ni cuentan en el promedio."}
      >
        {reviews.length === 0 ? (
          <div className="grid justify-items-center gap-2 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            <MessageSquareQuote className="size-6" />
            {en ? "No reviews yet. They arrive after appointments and delivered orders." : "Todavía no hay opiniones. Llegan después de las citas y de los pedidos entregados."}
          </div>
        ) : (
          <ul className="grid gap-3">
            {reviews.map((review) => (
              <li key={review.id} className={cn("grid gap-2 rounded-xl border p-4", review.hidden && "bg-muted/40")}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Stars value={review.rating} className="text-sm text-amber-500" />
                    <span className="text-sm font-semibold">{review.author || (en ? "Customer" : "Cliente")}</span>
                    <Badge variant="secondary">{review.source === "booking" ? (en ? "Appointment" : "Cita") : (en ? "Order" : "Pedido")}</Badge>
                    {review.productSlug && names.get(review.productSlug) && (
                      <span className="text-xs text-muted-foreground">{names.get(review.productSlug)}</span>
                    )}
                    {review.hidden && <Badge variant="outline">{en ? "Hidden" : "Oculta"}</Badge>}
                  </div>
                  <Button
                    type="button" variant="ghost" size="sm" className="rounded-full" disabled={pending}
                    onClick={() => toggle(review.id, !review.hidden)}
                  >
                    {review.hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                    {review.hidden ? (en ? "Show" : "Mostrar") : (en ? "Hide" : "Ocultar")}
                  </Button>
                </div>
                {review.comment && <p className={cn("text-sm", review.hidden && "text-muted-foreground")}>{review.comment}</p>}
                <time className="text-xs text-muted-foreground" dateTime={review.createdAt}>
                  {new Date(review.createdAt).toLocaleDateString(en ? "en-US" : "es-SV", { day: "numeric", month: "short", year: "numeric" })}
                </time>
              </li>
            ))}
          </ul>
        )}
      </FormSection>

      <FormSection
        title={en ? "Waitlist" : "Lista de espera"}
        text={en
          ? "People who asked to be emailed when a sold-out item is back or a full day frees up. Vitrina emails them automatically."
          : "Personas que pidieron un correo cuando vuelva un producto agotado o se libere un día completo. Vitrina les escribe automáticamente."}
      >
        {waiting.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><BellRing className="size-4" /> {en ? "Nobody is waiting right now." : "Nadie está esperando por ahora."}</p>
        ) : (
          <ul className="grid gap-2">
            {waiting.map(([slug, count]) => (
              <li key={slug} className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm">
                <span className="font-medium">{names.get(slug) ?? slug}</span>
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <BellRing className="size-3.5" />
                  {count === 1 ? (en ? "1 person" : "1 persona") : `${count} ${en ? "people" : "personas"}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </FormSection>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Star className="size-3.5" /> {en ? "Your shop shows the average and the latest reviews." : "Tu tienda muestra el promedio y las opiniones más recientes."}</p>
    </div>
  );
}
