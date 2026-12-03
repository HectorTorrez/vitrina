import { useState } from "react";
import { BellRing, Check, Loader2, MessageSquareQuote, Star } from "lucide-react";
import type { Product, Shop } from "../catalog";
import { useFormGuard } from "../formGuard";
import { useI18n, type Locale } from "../i18n";
import { formatRating, type PublicReview, type RatingStat } from "../reviews";
import { Stars } from "../Stars";
import { buttonRadiusClass, cardRadiusClass } from "../themes";
import { joinWaitlist } from "../waitlist";
import { cn } from "@/lib/utils";

export function ratingLabel(stat: RatingStat, locale: Locale) {
  const en = locale === "en";
  const count = stat.count === 1 ? (en ? "1 review" : "1 opinión") : `${stat.count} ${en ? "reviews" : "opiniones"}`;
  return `${formatRating(stat.average, locale)} · ${count}`;
}

export function RatingInline({ stat, className }: { stat?: RatingStat; className?: string }) {
  const { locale } = useI18n();
  if (!stat?.count) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", className)} aria-label={ratingLabel(stat, locale)}>
      <Star className="size-3.5 fill-current text-store-accent" aria-hidden="true" />
      <span aria-hidden="true" className="font-medium">{formatRating(stat.average, locale)}</span>
      <span aria-hidden="true" className="text-store-muted">({stat.count})</span>
    </span>
  );
}

function formatDate(date: string, locale: Locale) {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-SV", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(y, m - 1, d)));
}

export function StoreReviews({ shop, productSlug }: { shop: Pick<Shop, "reviews" | "products" | "style">; productSlug?: string }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const [expanded, setExpanded] = useState(false);
  const summary = shop.reviews;
  const items = (summary?.items ?? []).filter((r) => !productSlug || r.productSlug === productSlug);
  const stat: RatingStat | undefined = productSlug ? summary?.byProduct[productSlug] : summary;
  if (!stat?.count || items.length === 0) return null;
  const names = new Map(shop.products.map((p) => [p.slug, p.name]));
  const radius = cardRadiusClass(shop.style?.radius);
  const shown = expanded ? items : items.slice(0, 6);

  return (
    <section className="mt-14 grid gap-5 border-t border-store-rule pt-10" aria-labelledby="opiniones">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="opiniones" className="flex items-center gap-2 font-store text-2xl font-medium tracking-tight">
          <MessageSquareQuote className="size-5 text-store-muted" aria-hidden="true" />
          {en ? "Customer reviews" : "Opiniones de clientes"}
        </h2>
        <p className="flex items-center gap-2 text-sm">
          <Stars value={stat.average} className="text-base text-store-accent" label={`${formatRating(stat.average, locale)} / 5`} />
          <span className="font-semibold">{formatRating(stat.average, locale)}</span>
          <span className="text-store-muted">({stat.count})</span>
        </p>
      </div>
      <p className="-mt-2 text-xs text-store-muted">
        {en ? "Only people who booked or ordered here can leave a review." : "Solo pueden opinar quienes reservaron o compraron aquí."}
      </p>
      <ul className="grid gap-3 @2xl:grid-cols-2">
        {shown.map((review: PublicReview, index) => (
          <li key={index} className={cn("grid content-start gap-2 border border-store-rule bg-store-surface/70 p-4", radius)}>
            <div className="flex items-center justify-between gap-2">
              <Stars value={review.rating} className="text-sm text-store-accent" label={`${review.rating} / 5`} />
              <time dateTime={review.date} className="text-xs text-store-muted">{formatDate(review.date, locale)}</time>
            </div>
            {review.comment && <p className="text-sm leading-relaxed whitespace-pre-line">{review.comment}</p>}
            <p className="text-xs text-store-muted">
              <span className="font-semibold text-store-ink">{review.author || (en ? "Customer" : "Cliente")}</span>
              {!productSlug && review.productSlug && names.get(review.productSlug) && <> · {names.get(review.productSlug)}</>}
            </p>
          </li>
        ))}
      </ul>
      {items.length > shown.length && (
        <button type="button" onClick={() => setExpanded(true)}
          className="w-fit text-sm font-semibold underline underline-offset-4 hover:no-underline">
          {en ? `Show all ${items.length} reviews` : `Ver las ${items.length} opiniones`}
        </button>
      )}
    </section>
  );
}

export function WaitlistForm({ shop, product, date, className }: {
  shop: Pick<Shop, "slug" | "style" | "waitlist">;
  product: Pick<Product, "slug" | "name">;
  date?: string;
  className?: string;
}) {
  const { locale } = useI18n();
  const en = locale === "en";
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const { honeypot, guard } = useFormGuard();
  if (!shop.waitlist) return null;

  if (done) {
    return (
      <p role="status" className={cn("flex items-start gap-2 text-sm", className)}>
        <Check className="mt-0.5 size-4 shrink-0 text-store-accent" aria-hidden="true" />
        {date
          ? (en ? "Done. We'll email you if a time opens up that day." : "Listo. Te escribimos si se libera un horario ese día.")
          : (en ? `Done. We'll email you when ${product.name} is back.` : `Listo. Te escribimos cuando ${product.name} vuelva a estar disponible.`)}
      </p>
    );
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await joinWaitlist({ data: { shop: shop.slug, product: product.slug, date, email: email.trim(), locale, guard: guard() } })
      .catch(() => ({ ok: false as const, error: en ? "Could not save your request." : "No se pudo guardar tu aviso." }));
    setBusy(false);
    if (res.ok) setDone(true);
    else setError(res.error);
  }

  const inputId = "aviso-" + product.slug + (date ?? "");
  return (
    <form onSubmit={(e) => void send(e)} className={cn("relative grid gap-2", className)}>
      <label htmlFor={inputId} className="flex items-center gap-1.5 text-sm font-semibold">
        <BellRing className="size-4 text-store-muted" aria-hidden="true" />
        {date
          ? (en ? "Fully booked. Want a heads-up if a time opens?" : "Día completo. ¿Te avisamos si se libera un horario?")
          : (en ? "Want a heads-up when it's back?" : "¿Te avisamos cuando vuelva?")}
      </label>
      <div className="flex gap-2">
        <input
          id={inputId} type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder={en ? "you@email.com" : "tu@correo.com"}
          aria-invalid={Boolean(error) || undefined} aria-describedby={error ? inputId + "-error" : undefined}
          className={cn("h-11 min-w-0 flex-1 border border-store-rule bg-store-surface px-4 text-base text-store-ink outline-none placeholder:text-store-muted focus-visible:border-store-ink focus-visible:ring-2 focus-visible:ring-store-ink/20 sm:text-sm", buttonRadiusClass(shop.style?.radius))}
        />
        <button type="submit" disabled={busy}
          className={cn("inline-flex h-11 shrink-0 items-center gap-1.5 bg-store-ink px-4 text-sm font-semibold text-store-bg transition hover:opacity-90 disabled:opacity-60", buttonRadiusClass(shop.style?.radius))}>
          {busy && <Loader2 className="size-4 animate-spin" />}
          {en ? "Notify me" : "Avisarme"}
        </button>
      </div>
      {honeypot}
      {error && <p id={inputId + "-error"} role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}
    </form>
  );
}
