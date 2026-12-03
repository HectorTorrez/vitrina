import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Clock, Share2, ShoppingBag } from "lucide-react";
import { trackEvent } from "../analytics";
import { acceptsBookings, isProductAvailable, shopQuery, price, productImage, productImages, totalPrice, type Product, type Shop, type ShopStyle } from "../catalog";
import { mediaVariant, responsiveImage } from "../media";
import { useI18n } from "../i18n";
import { useShopRealtime } from "../realtime";
import { htmlLang, pageHead, resolveShopLocale, shareImage, shopAppHead, shopLocalBusinessSchema } from "../seo";
import { PublicBooking } from "../PublicBooking";
import { useCart } from "../store/CartContext";
import { StoreLayout } from "../store/StoreLayout";
import { badgeLabel, lowStockLabel, ProductCard, ProductImage, WhatsAppIcon } from "../store/StoreParts";
import { RatingInline, StoreReviews, WaitlistForm } from "../store/StoreReviews";
import type { RatingStat } from "../reviews";
import { buttonRadiusClass, cardRadiusClass, getTheme, storeFontStylesheetUrl } from "../themes";
import { cn } from "@/lib/utils";
import { useCopied } from "@/lib/useCopied";

export const Route = createFileRoute("/tienda/$shop/$product")({
  loader: async ({ context, params }) => {
    const shop = await context.queryClient.ensureQueryData(shopQuery(params.shop));
    if (!shop.products.some((p) => p.slug === params.product)) throw notFound();
    return shop;
  },
  head: ({ loaderData, params }) => {
    const p = loaderData?.products.find((item) => item.slug === params.product);
    if (!loaderData || !p) return {};
    const { name, origin } = loaderData;
    const shopLocale = resolveShopLocale(loaderData.locale);
    const currency = (loaderData.currency || "USD").toUpperCase();
    const shopUrl = origin + "/tienda/" + params.shop;
    const url = shopUrl + "/" + p.slug;
    const path = productImage(p);
    const image = path && new URL(path, origin).href;
    const preview = shareImage(path?.endsWith(".svg") ? undefined : path, origin, params.shop);
    const images = productImages(p).map((src) => new URL(src, origin).href);
    const reviewStat = loaderData.reviews?.byProduct[p.slug];
    const service = p.kind === "service";
    const displayedPrice = totalPrice(p);
    const kindLabel = shopLocale === "en"
      ? (service ? "Service by " : "Product by ")
      : (service ? "Servicio de " : "Producto de ");
    const unavailableLabel = shopLocale === "en" ? "Unavailable" : "No disponible";
    const summary = [
      p.name + " · " + kindLabel + name,
      ...(service ? [p.durationMinutes + " min"] : []),
      p.available ? price(displayedPrice, shopLocale, currency) : unavailableLabel,
    ].join(" · ");
    const description = p.description ? summary + ". " + p.description : summary;
    const shopDesc = loaderData.description.trim() || description;
    const avail = isProductAvailable(p);
    const offer = avail ? {
      "@type": "Offer", url, price: (displayedPrice / 100).toFixed(2), priceCurrency: currency,
      seller: { "@id": shopUrl + "#negocio" },
      ...(!service ? { availability: "https://schema.org/InStock" } : {}),
    } : undefined;
    const fontUrl = storeFontStylesheetUrl(loaderData.theme, loaderData.style);
    const meta = pageHead({
      title: p.name + " · " + name,
      description,
      url,
      image: preview,
      locale: shopLocale,
      structuredData: {
        "@graph": [
          shopLocalBusinessSchema(loaderData, shopUrl, shopDesc),
          {
            "@type": "WebPage", url, name: p.name, description, inLanguage: htmlLang(shopLocale),
            mainEntity: { "@id": url + "#ficha" },
            breadcrumb: { "@id": url + "#ruta" },
          },
          {
            "@type": service ? "Service" : "Product",
            "@id": url + "#ficha",
            name: p.name,
            url,
            description: p.description || summary,
            image: images.length > 1 ? images : image,
            offers: offer,
            ...(reviewStat?.count ? {
              aggregateRating: { "@type": "AggregateRating", ratingValue: reviewStat.average, reviewCount: reviewStat.count, bestRating: 5, worstRating: 1 },
            } : {}),
            ...(service ? { provider: { "@id": shopUrl + "#negocio" } } : {}),
          },
          {
            "@type": "BreadcrumbList",
            "@id": url + "#ruta",
            itemListElement: [
              { "@type": "ListItem", position: 1, name, item: shopUrl },
              { "@type": "ListItem", position: 2, name: p.name, item: url },
            ],
          },
        ],
      },
    });
    const app = shopAppHead(loaderData, getTheme(loaderData.theme).colors.bg);
    return {
      ...meta,
      meta: [...meta.meta, ...app.meta],
      links: [...meta.links, ...app.links, ...(fontUrl ? [{ rel: "stylesheet", href: fontUrl }] : [])],
    };
  },
  component: Details,
});

function Details() {
  const params = Route.useParams();
  const queryClient = useQueryClient();
  const { data } = useQuery({ ...shopQuery(params.shop), initialData: Route.useLoaderData() });
  useShopRealtime(params.shop, (event) => {
    if (event.topics.includes("shop")) {
      void queryClient.invalidateQueries({ queryKey: shopQuery(params.shop).queryKey });
    }
  });
  const { t } = useI18n();
  const p = data.products.find((item) => item.slug === params.product);
  if (!p) throw notFound();
  useEffect(() => {
    trackEvent(params.shop, "product_view", p.slug);
  }, [params.shop, p.slug]);
  const bookable = p.kind === "service" && p.available && acceptsBookings(data);
  const hasStickyProductBar = p.kind !== "service" && isProductAvailable(p);
  const others = data.products.filter((item) => item.slug !== p.slug).slice(0, 4);
  const url = data.origin + "/tienda/" + params.shop + "/" + p.slug;

  return (
    <StoreLayout shop={data} slug={params.shop} hideFloatingCart={hasStickyProductBar}>
      <div className="flex items-center justify-between gap-3 pt-4 pb-3 @3xl:pt-6 @3xl:pb-4">
        <Link to="/tienda/$shop" params={{ shop: params.shop }} className="inline-flex h-10 items-center gap-1.5 rounded-full pr-3.5 pl-2 text-sm font-medium transition active:scale-95 hover:bg-store-soft">
          <ArrowLeft className="size-4" /> {t("store.catalog")}
        </Link>
        <ShareButton url={url} title={p.name} />
      </div>
      <div className={cn("grid gap-6 @3xl:gap-12", "@3xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]")}>
        <div className="@3xl:sticky @3xl:top-24 @3xl:self-start">
          <ProductGallery key={p.slug} product={p} style={data.style} />
        </div>
        <Order key={p.slug} shop={data} rating={data.reviews?.byProduct[p.slug]} shopSlug={params.shop} product={p} phone={data.whatsapp} currency={data.currency} style={data.style}
          booking={bookable ? (
            <PublicBooking
              shop={params.shop}
              shopName={data.name}
              timeZone={data.timezone}
              horizonDays={data.bookingConfig?.horizonDays}
              staff={data.staff}
              service={p}
              waitlist={data.waitlist}
              style={data.style}
            />
          ) : null} />
      </div>

      <StoreReviews shop={data} productSlug={p.slug} />

      {others.length > 0 && (
        <section className="mt-16 grid gap-6 border-t border-store-rule pt-10 @3xl:mt-20">
          <h2 className="font-store text-2xl tracking-tight @3xl:text-3xl">{t("store.alsoLike")}</h2>
          <div className="grid grid-cols-2 gap-x-3.5 gap-y-7 @3xl:grid-cols-4 @3xl:gap-x-6">
            {others.map((item) => (
              <ProductCard
                key={item.slug}
                product={item}
                rating={data.reviews?.byProduct[item.slug]}
                style={data.style}
                currency={data.currency}
                link={{ shop: params.shop, product: item.slug }}
              />
            ))}
          </div>
        </section>
      )}
    </StoreLayout>
  );
}

function ProductGallery({ product, style }: { product: Product; style?: ShopStyle }) {
  const images = productImages(product);
  const radius = cardRadiusClass(style?.radius);
  const [current, setCurrent] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);

  if (images.length < 2) {
    return (
      <div className={cn("aspect-[4/5] overflow-hidden bg-store-soft @3xl:aspect-square", radius)}>
        <ProductImage product={product} priority sizes="(min-width: 768px) 50vw, 100vw" />
      </div>
    );
  }

  const scrollTo = (index: number) => {
    const next = (index + images.length) % images.length;
    setCurrent(next);
    const el = scrollerRef.current;
    if (el) el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== current && idx >= 0 && idx < images.length) setCurrent(idx);
  };

  const arrow = "hidden @3xl:grid absolute top-1/2 size-10 -translate-y-1/2 place-items-center rounded-full bg-store-surface/90 text-store-ink shadow backdrop-blur transition active:scale-95 hover:bg-store-surface";
  return (
    <div className="grid gap-3" role="region" aria-roledescription="carrusel" aria-label={"Fotos de " + product.name}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") scrollTo(current - 1);
        if (e.key === "ArrowRight") scrollTo(current + 1);
      }}>
      <div className={cn("relative overflow-hidden bg-store-soft", radius)}>
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="no-scrollbar flex aspect-[4/5] snap-x snap-mandatory overflow-x-auto @3xl:aspect-square"
        >
          {images.map((src, index) => (
            <div key={src + index} className="size-full shrink-0 snap-center">
              <img
                {...responsiveImage(src, "(min-width: 768px) 50vw, 100vw")}
                alt={`${product.name} · foto ${index + 1} de ${images.length}`}
                loading={index === 0 ? "eager" : "lazy"}
                fetchPriority={index === 0 ? "high" : undefined}
                decoding="async"
                referrerPolicy="no-referrer"
                className="size-full object-cover"
              />
            </div>
          ))}
        </div>
        <button type="button" aria-label="Foto anterior" onClick={() => scrollTo(current - 1)} className={cn(arrow, "left-3")}><ChevronLeft className="size-5" /></button>
        <button type="button" aria-label="Foto siguiente" onClick={() => scrollTo(current + 1)} className={cn(arrow, "right-3")}><ChevronRight className="size-5" /></button>
        <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-store-ink/75 px-2.5 py-1 font-mono text-xs text-store-bg">{current + 1}/{images.length}</span>
      </div>
      <div className="flex items-center justify-center gap-1.5 @3xl:hidden" aria-hidden="true">
        {images.map((_, index) => (
          <button
            key={index}
            type="button"
            tabIndex={-1}
            onClick={() => scrollTo(index)}
            className={cn(
              "h-1.5 rounded-full transition-all",
              index === current ? "w-5 bg-store-ink" : "w-1.5 bg-store-rule",
            )}
          />
        ))}
      </div>
      <div className="no-scrollbar hidden gap-2 overflow-x-auto pb-1 @3xl:flex">
        {images.map((src, index) => (
          <button
            key={src + index} type="button" aria-label={`Ver foto ${index + 1}`} aria-current={index === current}
            onClick={() => scrollTo(index)}
            className={cn("size-20 shrink-0 overflow-hidden rounded-xl ring-2 transition",
              index === current ? "ring-store-ink" : "ring-transparent opacity-70 hover:opacity-100")}
          >
            <img src={mediaVariant(src, 160)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="size-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
}

function ShareButton({ url, title }: { url: string; title: string }) {
  const [copied, copy] = useCopied(2000);
  const { t } = useI18n();
  async function share() {
    if (navigator.share) await navigator.share({ title, url }).catch(() => undefined);
    else await copy(url).catch(() => undefined);
  }
  return (
    <button type="button" onClick={() => void share()} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-store-rule px-3.5 text-sm font-medium transition hover:border-store-ink">
      {copied ? <Check className="size-4" /> : <Share2 className="size-4" />}
      {copied ? t("store.linkCopied") : t("store.share")}
    </button>
  );
}

function Order({ shop, rating, shopSlug, product, phone, currency, style, booking }: {
  shop: Pick<Shop, "slug" | "style" | "waitlist">; rating?: RatingStat;
  shopSlug: string; product: Product; phone: string; currency?: string; style?: ShopStyle; booking: ReactNode;
}) {
  const btnRadius = buttonRadiusClass(style?.radius);
  const { locale, t } = useI18n();
  const cart = useCart();
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [showMessage, setShowMessage] = useState(false);
  const service = product.kind === "service";
  const avail = isProductAvailable(product);
  const soldOut = product.available && product.stock != null && product.stock <= 0;
  const lowStock = lowStockLabel(product, locale);
  const total = totalPrice(product, choices);
  const options = product.options;
  const message = [
    (service ? t("store.waHelloService") : t("store.waHelloProduct")) + product.name,
    ...options.map((o) => o.name + " · " + (choices[o.name] ?? o.values[0])),
    "Total · " + price(total, locale, currency),
  ].join("\n");

  return (
    <section className="grid content-start gap-7">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium tracking-wide text-store-muted uppercase">
            {service ? t("store.service") : t("store.product")}
            {product.category ? ` · ${product.category}` : ""}
          </p>
          {badgeLabel(product.badge, locale) && (
            <span className="rounded-full bg-store-accent px-2.5 py-0.5 text-xs font-semibold text-store-accent-ink">
              {badgeLabel(product.badge, locale)}
            </span>
          )}
          {lowStock && (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              {lowStock}
            </span>
          )}
        </div>
        <h1 className="font-store text-[clamp(2.2rem,6cqw,3.75rem)] leading-[1.05] font-medium tracking-[-0.03em]">{product.name}</h1>
        {rating?.count ? (
          <a href="#opiniones" className="w-fit text-sm hover:underline hover:underline-offset-4"><RatingInline stat={rating} className="text-sm" /></a>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-2xl font-medium" aria-live="polite">
            {avail ? price(total, locale, currency) : soldOut ? (locale === "en" ? "Sold out" : "Agotado") : t("store.unavailable")}
          </p>
          {avail && (product.compareAtCents ?? 0) > product.priceCents && (
            <span className="font-mono text-base text-store-muted line-through">{price(product.compareAtCents ?? 0, locale, currency)}</span>
          )}
          {service && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-store-soft px-3 py-1 text-sm font-medium">
              <Clock className="size-3.5" /> {product.durationMinutes} min
            </span>
          )}
        </div>
        {service && !booking && avail && <p className="text-store-muted">{t("store.confirmByWa")}</p>}
      </div>

      {product.description && (
        <p className="max-w-prose leading-relaxed whitespace-pre-line text-store-muted">{product.description}</p>
      )}

      {options.map((o) => (
        <fieldset key={o.name} className="grid gap-3">
          <legend className="mb-3 flex w-full items-baseline justify-between text-sm font-semibold">
            {o.name}
            <span className="font-normal text-store-muted">{choices[o.name] ?? o.values[0]}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {o.values.map((v, i) => {
              const checked = (choices[o.name] ?? o.values[0]) === v;
              const extra = o.prices?.[i] ?? 0;
              return (
                <label key={v} className={cn(
                  "relative inline-flex min-h-11 cursor-pointer items-center gap-2 border px-4 py-2 text-sm font-medium transition",
                  btnRadius,
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-store-ink",
                  checked ? "border-store-ink bg-store-ink text-store-bg" : "border-store-rule bg-store-surface hover:border-store-ink",
                )}>
                  <input type="radio" name={o.name} className="sr-only" checked={checked} onChange={() => setChoices({ ...choices, [o.name]: v })} />
                  {v}
                  {extra > 0 && <span className={cn("font-mono text-xs", checked ? "opacity-75" : "text-store-muted")}>+{price(extra, locale)}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}

      {booking}

      {avail ? (
        <div className="grid gap-2.5">
          {!service && cart && (
            <button
              type="button"
              onClick={() => cart.addProduct(product, choices)}
              className={cn("flex h-13 items-center justify-center gap-2 bg-store-accent px-6 font-semibold text-store-accent-ink transition active:scale-[0.98] hover:opacity-90", btnRadius)}
            >
              <ShoppingBag className="size-5" />
              {locale === "en" ? "Add to bag" : "Agregar al pedido"} · {price(total, locale, currency)}
            </button>
          )}
          {phone ? (
            <a
              onClick={() => trackEvent(shopSlug, "whatsapp_click", product.slug)}
              className={cn(
                "flex h-13 items-center justify-center gap-2 px-6 font-semibold transition active:scale-[0.98]",
                btnRadius,
                booking || (!service && cart) ? "border border-store-rule hover:border-store-ink" : "bg-store-accent text-store-accent-ink hover:opacity-90",
              )}
              href={"https://wa.me/" + phone + "?text=" + encodeURIComponent(message)} target="_blank" rel="noreferrer"
            >
              <WhatsAppIcon className="size-5" />
              {service
                ? (booking ? t("store.askWaBooking") : t("store.askWaHours"))
                : t("store.orderWa") + " · " + price(total, locale, currency)}
            </a>
          ) : booking ? null : (
            <div className="grid gap-3">
              <button type="button" onClick={() => setShowMessage(true)} className={cn("h-13 px-6 font-semibold transition active:scale-[0.98]", btnRadius, !service && cart ? "border border-store-rule hover:border-store-ink" : "bg-store-accent text-store-accent-ink hover:opacity-90")}>
                {service ? t("store.prepareInquiry") : t("store.prepareOrder")}
              </button>
              {showMessage && (
                <div role="status" className={cn("grid gap-2 border border-store-rule bg-store-surface p-4 text-sm", cardRadiusClass(style?.radius))}>
                  <p className="font-semibold">{t("store.sampleMsg")}</p>
                  <pre className="font-sans whitespace-pre-wrap text-store-muted">{message}</pre>
                </div>
              )}
            </div>
          )}

          {!service && (
            <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-store-rule bg-store-bg/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] backdrop-blur-md @3xl:hidden">
              <div className="grid min-w-0 shrink-0">
                <span className="text-[11px] font-medium tracking-wide text-store-muted uppercase">Total</span>
                <span className="font-mono text-lg leading-tight font-bold">{price(total, locale, currency)}</span>
              </div>
              {cart ? (
                <button
                  type="button"
                  onClick={() => cart.addProduct(product, choices)}
                  className={cn("flex h-12 min-w-0 flex-1 items-center justify-center gap-2 bg-store-accent px-5 text-sm font-semibold text-store-accent-ink shadow-sm transition active:scale-[0.98] hover:opacity-90", btnRadius)}
                >
                  <ShoppingBag className="size-4 shrink-0" />
                  <span className="truncate">{locale === "en" ? "Add to bag" : "Agregar al pedido"}</span>
                </button>
              ) : phone ? (
                <a
                  onClick={() => trackEvent(shopSlug, "whatsapp_click", product.slug)}
                  href={"https://wa.me/" + phone + "?text=" + encodeURIComponent(message)}
                  target="_blank"
                  rel="noreferrer"
                  className={cn("flex h-12 min-w-0 flex-1 items-center justify-center gap-2 bg-store-accent px-5 text-sm font-semibold text-store-accent-ink shadow-sm transition active:scale-[0.98] hover:opacity-90", btnRadius)}
                >
                  <WhatsAppIcon className="size-4 shrink-0" />
                  <span className="truncate">{t("store.orderWa")}</span>
                </a>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <div className={cn("grid gap-4 border border-store-rule bg-store-surface p-4", cardRadiusClass(style?.radius))}>
          <p className="text-store-muted">
            {soldOut
              ? (locale === "en" ? "This item is currently sold out." : "Este producto está agotado por el momento.")
              : t("store.optionUnavailable")}
          </p>
          <WaitlistForm shop={shop} product={product} />
        </div>
      )}
    </section>
  );
}
