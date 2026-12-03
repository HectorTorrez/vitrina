import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpDown, Search, X } from "lucide-react";
import { trackEvent } from "../analytics";
import { acceptsBookings, shopQuery, productImage, type Product, type Shop } from "../catalog";
import { useI18n } from "../i18n";
import { useShopRealtime } from "../realtime";
import { htmlLang, pageHead, resolveShopLocale, shareImage, shopAppHead, shopLocalBusinessSchema } from "../seo";
import { foldAccents } from "../slug";
import { useCart } from "../store/CartContext";
import { StoreLayout } from "../store/StoreLayout";
import { ProductCard, ShopHero, StorePoliciesAndFaqs } from "../store/StoreParts";
import { StoreReviews } from "../store/StoreReviews";
import { getTheme, storeFontStylesheetUrl, themeStyle } from "../themes";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/tienda/$shop/")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(shopQuery(params.shop)),
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
    const { name, origin, products } = loaderData;
    const shopLocale = resolveShopLocale(loaderData.locale);
    const image = shareImage(products.map(productImage).find((src) => src && !src.endsWith(".svg")), origin, params.shop);
    const url = origin + "/tienda/" + params.shop;
    const description = loaderData.description.trim() || (
      shopLocale === "en"
        ? "Explore " + name + "'s catalog and prices on Vitrina."
        : "Explorá el catálogo y los precios de " + name + " en Vitrina."
    );
    const business = shopLocalBusinessSchema(loaderData, url, description, image);
    const faqItems = (loaderData.faqs ?? []).filter((f) => f.question.trim() && f.answer.trim());
    const fontUrl = storeFontStylesheetUrl(loaderData.theme, loaderData.style);
    const meta = pageHead({
      title: name + (shopLocale === "en" ? " · Catalog on Vitrina" : " · Catálogo en Vitrina"),
      description,
      url,
      image,
      locale: shopLocale,
      indexable: products.length > 0,
      structuredData: {
        "@graph": [
          business,
          {
            "@type": "CollectionPage",
            name,
            url,
            description,
            inLanguage: htmlLang(shopLocale),
            about: { "@id": url + "#negocio" },
            mainEntity: products.length ? {
              "@type": "ItemList",
              itemListElement: products.map((product, index) => ({
                "@type": "ListItem", position: index + 1, name: product.name, url: url + "/" + product.slug,
              })),
            } : undefined,
          },
          ...(faqItems.length > 0
            ? [{
                "@type": "FAQPage",
                mainEntity: faqItems.map((faq) => ({
                  "@type": "Question",
                  name: faq.question,
                  acceptedAnswer: { "@type": "Answer", text: faq.answer },
                })),
              }]
            : []),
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
  component: Catalog,
});

type Filter = "all" | Product["kind"];
type SortMode = "default" | "price-asc" | "price-desc";

const sortItemClass = "cursor-pointer rounded-xl py-2 pl-3 focus:bg-store-soft focus:text-store-ink [&_svg:not([class*='text-'])]:text-store-ink";

const normalize = (text: string) => foldAccents(text).toLowerCase();

function CatalogGrid({ shop, data, products }: { shop: string; data: Shop; products: Product[] }) {
  const cart = useCart();
  const cartQtyBySlug = useMemo(() => {
    const map = new Map<string, number>();
    if (!cart) return map;
    for (const item of cart.items) {
      map.set(item.slug, (map.get(item.slug) ?? 0) + item.quantity);
    }
    return map;
  }, [cart?.items]);

  return (
    <div className={data.style?.catalogLayout === "list"
      ? "mt-6 grid gap-3 @3xl:mt-8 @3xl:grid-cols-2"
      : "mt-6 grid grid-cols-2 gap-x-3.5 gap-y-7 @3xl:mt-8 @3xl:grid-cols-3 @3xl:gap-x-6 @3xl:gap-y-10 @5xl:grid-cols-4"}>
      {products.map((p, index) => {
        const inCartQty = cartQtyBySlug.get(p.slug) ?? 0;
        const atStockLimit = p.stock != null && inCartQty >= p.stock;
        const canQuickAdd = p.kind === "product" && p.options.length === 0;
        return (
          <ProductCard
            key={p.slug}
            product={p}
            rating={data.reviews?.byProduct[p.slug]}
            style={data.style}
            currency={data.currency}
            link={{ shop, product: p.slug }}
            onQuickAdd={canQuickAdd && cart ? () => cart.addProduct(p, {}, { openDrawer: false }) : undefined}
            inCartQty={inCartQty}
            atStockLimit={atStockLimit}
            priority={index < 4}
          />
        );
      })}
    </div>
  );
}

function Catalog() {
  const { shop } = Route.useParams();
  const queryClient = useQueryClient();
  const { data } = useQuery({ ...shopQuery(shop), initialData: Route.useLoaderData() });
  useShopRealtime(shop, (event) => {
    if (event.topics.includes("shop")) {
      void queryClient.invalidateQueries({ queryKey: shopQuery(shop).queryKey });
    }
  });
  const { locale, t } = useI18n();
  const en = locale === "en";
  const [filter, setFilter] = useState<Filter>("all");
  const [category, setCategory] = useState<string>("all");
  const [sort, setSort] = useState<SortMode>("default");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  useEffect(() => {
    trackEvent(shop, "shop_view");
  }, [shop]);
  const bookable = acceptsBookings(data) && data.products.some((p) => p.kind === "service");

  const categories = useMemo(() => {
    const seen = new Map<string, string>();
    for (const p of data.products) {
      const cat = p.category?.trim();
      if (cat && !seen.has(cat.toLowerCase())) seen.set(cat.toLowerCase(), cat);
    }
    return Array.from(seen.values());
  }, [data.products]);

  const counts = useMemo(() => {
    let product = 0;
    let service = 0;
    for (const p of data.products) {
      if (p.kind === "service") service++;
      else product++;
    }
    return { all: data.products.length, product, service };
  }, [data.products]);

  const visible = useMemo(() => {
    const words = normalize(deferredQuery.trim());
    const filtered = data.products.filter((p) =>
      (filter === "all" || p.kind === filter) &&
      (category === "all" || (p.category?.trim().toLowerCase() === category.toLowerCase())) &&
      (!words || normalize(p.name).includes(words) || normalize(p.category ?? "").includes(words)));
    if (sort === "price-asc") {
      return [...filtered].sort((a, b) => a.priceCents - b.priceCents || a.position - b.position);
    }
    if (sort === "price-desc") {
      return [...filtered].sort((a, b) => b.priceCents - a.priceCents || a.position - b.position);
    }
    return filtered;
  }, [data.products, filter, category, sort, deferredQuery]);

  const hasActiveFilters = filter !== "all" || category !== "all" || query.trim() !== "";
  const clearFilters = () => {
    setFilter("all");
    setCategory("all");
    setQuery("");
  };

  const filters: { value: Filter; label: string }[] = [
    { value: "all", label: t("store.filterAll") },
    { value: "service", label: t("store.filterServices") },
    { value: "product", label: t("store.filterProducts") },
  ];
  const showFilters = counts.product > 0 && counts.service > 0;
  const showSort = counts.all > 1;
  const showSearch = counts.all > 4;
  const showToolbar = showFilters || showSearch;
  const sortControl = (
    <Select value={sort} onValueChange={(value) => setSort(value as SortMode)}>
      <SelectTrigger
        aria-label={en ? "Sort by" : "Ordenar por"}
        className="h-10 shrink-0 cursor-pointer gap-1.5 rounded-full border-store-rule bg-store-surface pr-3 pl-3.5 text-sm font-medium text-store-ink shadow-none hover:border-store-ink focus-visible:border-store-ink focus-visible:ring-store-ink/15 data-[state=open]:border-store-ink @xl:h-9 dark:bg-store-surface dark:hover:bg-store-surface [&_svg:not([class*='text-'])]:text-store-muted"
      >
        <ArrowUpDown className="size-3.5" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        position="popper"
        align="end"
        style={themeStyle(data.theme, data.accentColor, data.style)}
        className="min-w-44 rounded-2xl border-store-rule bg-store-surface p-1 text-store-ink shadow-lg"
      >
        <SelectItem value="default" className={sortItemClass}>{en ? "Featured" : "Destacados"}</SelectItem>
        <SelectItem value="price-asc" className={sortItemClass}>{en ? "Price: low to high" : "Menor precio"}</SelectItem>
        <SelectItem value="price-desc" className={sortItemClass}>{en ? "Price: high to low" : "Mayor precio"}</SelectItem>
      </SelectContent>
    </Select>
  );

  return (
    <StoreLayout shop={data} slug={shop}>
      <ShopHero shop={data} bookable={bookable} onWhatsAppClick={() => trackEvent(shop, "whatsapp_click")} />

      <div className="mb-3 flex items-center justify-between gap-3 @3xl:mb-4">
        <h2 className="font-store text-2xl font-medium tracking-[-0.02em] @3xl:text-3xl">{t("store.catalog")}</h2>
        <div className="flex items-center gap-3">
          {counts.all > 0 && (
            <p className="text-sm text-store-muted tabular-nums">
              {counts.all} {counts.all === 1 ? t("store.optionSingular") : t("store.optionPlural")}
            </p>
          )}
          {showSort && !showToolbar && sortControl}
        </div>
      </div>

      {showToolbar && (
      <div className="sticky top-16 z-20 -mx-4 flex flex-wrap items-center gap-2 border-y border-store-rule bg-store-bg/92 px-4 py-2.5 backdrop-blur-md @3xl:mx-0 @3xl:rounded-full @3xl:border @3xl:px-3 @3xl:py-2">
        {showFilters && (
          <div className="no-scrollbar flex max-w-full gap-1 overflow-x-auto" role="tablist" aria-label={t("store.catalog")}>
            {filters.map((option) => (
              <button
                key={option.value} type="button" role="tab" aria-selected={filter === option.value}
                onClick={() => setFilter(option.value)}
                className={cn(
                  "h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition active:scale-95",
                  filter === option.value ? "bg-store-accent text-store-accent-ink" : "hover:bg-store-soft",
                )}
              >
                {option.label} <span className="ml-0.5 opacity-60">{counts[option.value]}</span>
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex w-full items-center gap-2 @xl:w-auto @xl:flex-initial">
          {showSearch && (
            <label className="relative flex min-w-0 flex-1 items-center @xl:w-56 @xl:flex-initial">
              <Search className="pointer-events-none absolute left-3 size-4 text-store-muted" />
              <input
                type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("store.searchPlaceholder")}
                className="h-10 w-full rounded-full border border-store-rule bg-store-surface pr-9 pl-9 text-base text-store-ink outline-none placeholder:text-store-muted focus:border-store-ink @xl:h-9 @xl:text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button type="button" aria-label={t("store.clearSearch")} onClick={() => setQuery("")} className="absolute right-2 grid size-7 place-items-center rounded-full hover:bg-store-soft">
                  <X className="size-3.5" />
                </button>
              )}
            </label>
          )}
          {showSort && showToolbar && sortControl}
        </div>
      </div>
      )}

      {categories.length > 0 && (
        <div className="no-scrollbar -mx-4 mt-3.5 flex flex-nowrap gap-2 overflow-x-auto px-4 pb-1 @2xl:mx-0 @2xl:flex-wrap @2xl:px-0" role="tablist" aria-label="Categories">
          <button
            type="button" role="tab" aria-selected={category === "all"}
            onClick={() => setCategory("all")}
            className={cn(
              "h-9 shrink-0 rounded-full border px-3.5 text-xs font-medium transition active:scale-95",
              category === "all" ? "border-store-ink bg-store-ink text-store-bg" : "border-store-rule bg-store-surface/60 hover:border-store-ink",
            )}
          >
            {t("store.filterAll")}
          </button>
          {categories.map((cat) => (
            <button
              key={cat} type="button" role="tab" aria-selected={category === cat}
              onClick={() => setCategory(cat)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3.5 text-xs font-medium transition active:scale-95",
                category === cat ? "border-store-ink bg-store-ink text-store-bg" : "border-store-rule bg-store-surface/60 hover:border-store-ink",
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {visible.length > 0 ? (
        <CatalogGrid shop={shop} data={data} products={visible} />
      ) : (
        <div className="mt-8 grid justify-items-center gap-3 rounded-2xl border border-dashed border-store-rule px-6 py-16 text-center">
          <p className="font-store text-2xl">{counts.all ? t("store.noResults") : t("store.comingSoon")}</p>
          <p className="text-store-muted">
            {counts.all ? t("store.noResultsDesc") : t("store.comingSoonDesc")}
          </p>
          {counts.all > 0 && hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-1 inline-flex h-10 items-center rounded-full border border-store-ink px-4 text-sm font-medium transition active:scale-95 hover:bg-store-ink hover:text-store-bg"
            >
              {en ? "Clear filters" : "Limpiar filtros"}
            </button>
          )}
        </div>
      )}

      <StoreReviews shop={data} />
      <StorePoliciesAndFaqs shop={data} />
    </StoreLayout>
  );
}
