import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState, type ReactElement } from "react";
import { Tooltip } from "radix-ui";
import {
  ArrowRight, ArrowUpRight, CalendarDays, Check, Copy, Download, LayoutGrid, LogOut, Menu, MessageCircle, Package, Palette, PanelLeftClose, PanelLeftOpen, Plus, QrCode, ShoppingBag, Sparkles, Store, TrendingUp, Users,
  type LucideIcon,
} from "lucide-react";
import { getPanel, type PanelShop } from "../panel";
import { SectionHead } from "../PanelForm";
import { formatLocal, shopToday } from "../booking";
import { acceptsBookings, price, shopQuery } from "../catalog";
import { LanguageSwitcher, useI18n } from "../i18n";
import { usePanelRealtime } from "../realtime";
import { useCopied } from "@/lib/useCopied";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

const PanelAgenda = lazy(() => import("../PanelAgenda").then((m) => ({ default: m.PanelAgenda })));
const PanelCatalog = lazy(() => import("../PanelCatalog").then((m) => ({ default: m.PanelCatalog })));
const PanelOrders = lazy(() => import("../PanelOrders").then((m) => ({ default: m.PanelOrders })));
const ProfileEditor = lazy(() => import("../PanelProfile").then((m) => ({ default: m.ProfileEditor })));
const CreateShopWizard = lazy(() => import("../PanelProfile").then((m) => ({ default: m.CreateShopWizard })));
const PanelTeam = lazy(() => import("../PanelTeam").then((m) => ({ default: m.PanelTeam })));
const StoryCardSheet = lazy(() => import("../StoryCardSheet").then((m) => ({ default: m.StoryCardSheet })));

function PanelSectionSkeleton() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <div className="h-3.5 w-20 animate-pulse rounded bg-muted" />
        <div className="h-9 w-56 animate-pulse rounded-lg bg-muted" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-28 animate-pulse rounded-2xl border bg-card" />
        <div className="h-28 animate-pulse rounded-2xl border bg-card" />
        <div className="h-28 animate-pulse rounded-2xl border bg-card" />
      </div>
      <div className="h-64 animate-pulse rounded-2xl border bg-card" />
    </div>
  );
}

type Section = "inicio" | "catalogo" | "pedidos" | "agenda" | "tienda" | "equipo" | "alta";
const sections: Section[] = ["inicio", "catalogo", "pedidos", "agenda", "tienda", "equipo", "alta"];

export const Route = createFileRoute("/panel")({
  validateSearch: (search: Record<string, unknown>): { seccion?: Section; tienda?: string } => ({
    seccion: sections.includes(search.seccion as Section) ? (search.seccion as Section) : undefined,
    tienda: typeof search.tienda === "string" ? search.tienda.slice(0, 64) : undefined,
  }),
  beforeLoad: async () => {
    const panel = await getPanel();
    if (!panel) throw redirect({ to: "/ingresar" });
    return { panel };
  },
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () => ({ meta: [{ title: "Panel · Vitrina" }] }),
  component: Panel,
});

const CompactSidebar = createContext(false);

function SidebarTip({ label, children }: { label: string; children: ReactElement }) {
  const compact = useContext(CompactSidebar);
  if (!compact) return children;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
          <Tooltip.Content side="right" sideOffset={10} collisionPadding={8}
            className="z-50 max-w-xs rounded-md bg-ink-dark px-3 py-1.5 text-sm text-white shadow-md">
            {label}
            <Tooltip.Arrow className="fill-ink-dark" />
          </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function Panel() {
  const { panel } = Route.useRouteContext();
  const router = useRouter();
  const queryClient = useQueryClient();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { locale, t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const invalidateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (invalidateTimer.current) clearTimeout(invalidateTimer.current);
  }, []);
  usePanelRealtime((event) => {
    void queryClient.invalidateQueries({ queryKey: shopQuery(event.shop).queryKey });
    if (invalidateTimer.current) clearTimeout(invalidateTimer.current);
    invalidateTimer.current = setTimeout(() => {
      void router.invalidate();
    }, 150);
  });
  const shop = panel.shops.find((s) => s.slug === search.tienda) ?? panel.shops[0];
  const role = shop?.role ?? "owner";
  const canCatalog = panel.operator || role === "owner" || role === "editor";
  const canOwner = panel.operator || role === "owner";
  const allowedSection = (sec: Section | undefined): boolean => {
    if (!sec) return false;
    if (sec === "alta") return panel.operator || !shop;
    if (!shop) return false;
    if (sec === "catalogo") return canCatalog;
    if (sec === "tienda" || sec === "equipo") return canOwner;
    return true;
  };
  const section: Section = allowedSection(search.seccion)
    ? search.seccion!
    : shop ? "inicio" : "alta";
  const go = (seccion: Section) => {
    setMenuOpen(false);
    void navigate({ search: (prev) => ({ ...prev, seccion }) });
  };
  const switchShop = (tienda: string) => {
    setMenuOpen(false);
    void navigate({ search: { tienda, seccion: section === "alta" ? "inicio" : section } });
  };
  const localizedNav: { value: Section; label: string; icon: LucideIcon }[] = [
    { value: "inicio", label: t("panel.nav.home"), icon: LayoutGrid },
    ...(canCatalog ? [{ value: "catalogo" as const, label: t("panel.nav.catalog"), icon: Package }] : []),
    { value: "pedidos", label: locale === "en" ? "Orders" : "Pedidos", icon: ShoppingBag },
    { value: "agenda", label: t("panel.nav.agenda"), icon: CalendarDays },
    ...(canOwner
      ? [
          { value: "tienda" as const, label: t("panel.nav.shop"), icon: Palette },
          { value: "equipo" as const, label: locale === "en" ? "Team" : "Equipo", icon: Users },
        ]
      : []),
  ];
  const items = [...(shop ? localizedNav : []), ...(panel.operator ? [{ value: "alta" as const, label: t("panel.nav.create"), icon: Plus }] : [])];
  const upcoming = shop?.bookings.filter((booking) => booking.editable).length ?? 0;
  const newOrders = shop?.orders?.filter((order) => order.status === "new").length ?? 0;
  const current = items.find((item) => item.value === section);

  const sidebar = (
    <div className="flex h-full min-w-0 flex-col gap-6 overflow-y-auto px-3 py-5">
      <div className="flex items-center justify-between group-data-[compact]/sidebar:justify-center">
        <Link to="/" className="px-3 font-display text-2xl font-bold tracking-tighter group-data-[compact]/sidebar:hidden">vitrina</Link>
        <Button type="button" variant="ghost" size="icon" aria-controls="panel-navigation" aria-expanded={!collapsed}
          aria-label={collapsed ? t("panel.expandSidebar") : t("panel.collapseSidebar")}
          title={collapsed ? t("panel.expandSidebar") : t("panel.collapseSidebar")}
          onClick={() => setCollapsed((value) => !value)}
          className="hidden text-neutral-400 hover:bg-white/10 hover:text-white group-data-[desktop]/sidebar:inline-flex">
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
      </div>

      {shop && (
        panel.shops.length > 1 ? (
          <Select value={shop.slug} onValueChange={switchShop}>
            <SidebarTip label={shop.name}>
              <SelectTrigger aria-label={shop.name} className="group-data-[compact]/sidebar:justify-center group-data-[compact]/sidebar:px-0 group-data-[compact]/sidebar:[&>svg]:hidden h-auto w-full rounded-xl border-white/10 bg-white/5 px-3 py-2.5 text-left text-white hover:bg-white/10 [&_svg]:text-white/60!">
                <ShopBadge name={shop.name} slug={shop.slug} logoUrl={shop.logoUrl} />
              </SelectTrigger>
            </SidebarTip>
            <SelectContent>
              {panel.shops.map((s) => <SelectItem key={s.slug} value={s.slug}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <div title={shop.name} className="group-data-[compact]/sidebar:flex group-data-[compact]/sidebar:justify-center group-data-[compact]/sidebar:px-0 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5"><ShopBadge name={shop.name} slug={shop.slug} logoUrl={shop.logoUrl} /></div>
        )
      )}

      <nav className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1" aria-label="Sections">
        {items.map(({ value, label, icon: Icon }) => (
          <SidebarTip key={value} label={label}>
            <button
              type="button" onClick={() => go(value)} aria-current={section === value ? "page" : undefined}
              className={cn(
                "group-data-[compact]/sidebar:justify-center group-data-[compact]/sidebar:px-0 flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition",
                section === value ? "bg-white/10 text-white" : "text-neutral-400 hover:bg-white/5 hover:text-white",
              )}
            >
              <Icon className={cn("size-4.5", section === value && "text-brand")} />
              <span className="min-w-0 flex-1 truncate text-left group-data-[compact]/sidebar:sr-only">{label}</span>
              {value === "pedidos" && newOrders > 0 && <span className="group-data-[compact]/sidebar:sr-only rounded-full bg-brand px-1.5 text-xs leading-5 font-semibold text-ink-dark">{newOrders}</span>}
              {value === "agenda" && upcoming > 0 && <span className="group-data-[compact]/sidebar:sr-only rounded-full bg-brand px-1.5 text-xs leading-5 font-semibold text-ink-dark">{upcoming}</span>}
              {value === "catalogo" && shop && <span className="group-data-[compact]/sidebar:sr-only text-xs text-neutral-500">{shop.products.length}</span>}
            </button>
          </SidebarTip>
        ))}
      </nav>

      <div className="mt-auto grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
        <div className="flex justify-center group-data-[compact]/sidebar:justify-center">
          <LanguageSwitcher variant="dark" className="w-full justify-center group-data-[compact]/sidebar:w-auto" />
        </div>
        {shop && (
          <SidebarTip label={t("panel.viewShop")}>
            <a href={"/tienda/" + shop.slug} target="_blank" rel="noreferrer"
              className="flex h-10 items-center justify-center gap-2 rounded-lg bg-brand px-3 text-sm font-semibold text-ink-dark transition hover:bg-[#ffb088]">
              <span className="group-data-[compact]/sidebar:sr-only">{t("panel.viewShop")}</span> <ArrowUpRight className="size-4" />
            </a>
          </SidebarTip>
        )}
        <PanelAccount email={panel.email} className="border-t border-white/10 px-1 pt-3" />
      </div>
    </div>
  );

  return (
    <div className={cn("min-h-svh bg-background", section !== "alta" && (collapsed ? "lg:pl-18" : "lg:pl-64"))}>
      {section === "alta" ? (
        <header className="bg-ink-dark text-white">
          <div className="mx-auto flex h-14 w-[min(100%-32px,1120px)] items-center gap-4">
            <Link to="/" className="shrink-0 font-display text-xl font-bold tracking-tighter">vitrina</Link>
            {shop && (
              <Button variant="ghost" size="sm" onClick={() => go("inicio")} className="shrink-0 text-white hover:bg-white/10 hover:text-white">
                Volver al panel
              </Button>
            )}
            <PanelAccount email={panel.email} className="ml-auto max-w-72" />
          </div>
        </header>
      ) : (
        <>
          <aside data-desktop="" id="panel-navigation" data-compact={collapsed ? "" : undefined} className={cn("group/sidebar fixed inset-y-0 left-0 z-40 hidden overflow-hidden bg-ink-dark text-white lg:block", collapsed ? "w-18" : "w-64")}>
            <Tooltip.Provider delayDuration={150}>
              <CompactSidebar.Provider value={collapsed}>{sidebar}</CompactSidebar.Provider>
            </Tooltip.Provider>
          </aside>

          <header className="sticky top-0 z-40 flex h-14 items-center gap-3 bg-ink-dark px-4 text-white lg:hidden">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="-ml-2 rounded-full text-white hover:bg-white/10 hover:text-white" aria-label="Abrir menú"><Menu /></Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 border-0 bg-ink-dark p-0 text-white [&>button:last-child]:text-neutral-400">
                <SheetTitle className="sr-only">Menú</SheetTitle>
                {sidebar}
              </SheetContent>
            </Sheet>
            <span className="font-display text-xl font-bold tracking-tighter">vitrina</span>
            {current && <span className="truncate text-sm text-neutral-400">/ {current.label}</span>}
            {shop && (
              <Button asChild size="sm" className="ml-auto rounded-full bg-brand text-ink-dark hover:bg-[#ffb088]">
                <a href={"/tienda/" + shop.slug} target="_blank" rel="noreferrer">Ver tienda <ArrowUpRight /></a>
              </Button>
            )}
          </header>
        </>
      )}

      <main className="mx-auto w-[min(100%-32px,1120px)] pt-6 pb-28 sm:pt-10 lg:pb-24">
        <Suspense fallback={<PanelSectionSkeleton />}>
          {section === "inicio" && shop && <Overview shop={shop} go={go} />}
          {section === "catalogo" && shop && canCatalog && <PanelCatalog key={shop.slug} shop={shop} />}
          {section === "pedidos" && shop && <PanelOrders key={shop.slug} shop={shop} />}
          {section === "agenda" && shop && <PanelAgenda key={shop.slug} shop={shop} />}
          {section === "tienda" && shop && canOwner && (
            <div className="grid gap-6">
              <SectionHead label={t("profile.sectionLabel")} title={t("profile.sectionTitle")} text={t("profile.sectionText")} />
              <ProfileEditor key={shop.slug} shop={shop} />
            </div>
          )}
          {section === "equipo" && shop && canOwner && <PanelTeam key={shop.slug} shop={shop} currentEmail={panel.email} />}
          {section === "alta" && (
            <div className="grid gap-6">
              <SectionHead
                label={panel.operator ? "Operador" : "Empezá"}
                title={panel.operator ? "Dar de alta una tienda" : "Abrí tu tienda"}
                text={panel.operator ? "Creá la tienda y habilitá el correo de quien la va a administrar." : "Tu cuenta todavía no tiene una tienda. Son tres pasos cortos."}
              />
              <CreateShopWizard operator={panel.operator} />
            </div>
          )}
        </Suspense>
      </main>

      {section !== "alta" && shop && (
        <nav
          aria-label="Mobile navigation"
          className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink-dark/95 text-white backdrop-blur-md lg:hidden"
        >
          <div className="mx-auto flex h-15 max-w-lg items-stretch justify-around px-1">
            {localizedNav
              .filter((item) => item.value !== "equipo")
              .map(({ value, label, icon: Icon }) => {
                const active = section === value;
                const badge = value === "pedidos" ? newOrders : value === "agenda" ? upcoming : 0;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => go(value)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition active:scale-95",
                      active ? "text-brand" : "text-neutral-400 hover:text-white",
                    )}
                  >
                    <span className="relative">
                      <Icon className="size-5" />
                      {badge > 0 && (
                        <span className="absolute -top-1.5 -right-2.5 grid min-w-4 place-items-center rounded-full bg-brand px-1 font-mono text-[10px] leading-4 font-bold text-ink-dark">
                          {badge > 99 ? "99+" : badge}
                        </span>
                      )}
                    </span>
                    <span className="max-w-full truncate">{label}</span>
                  </button>
                );
              })}
          </div>
        </nav>
      )}
      <Toaster position="bottom-center" offset={{ bottom: "5rem" }} richColors />
    </div>
  );
}

function PanelAccount({ email, className }: { email: string; className: string }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2 group-data-[compact]/sidebar:flex-col", className)}>
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold uppercase">{email[0]}</span>
      <span className="min-w-0 flex-1 truncate text-sm text-neutral-400 group-data-[compact]/sidebar:sr-only" title={email}>{email}</span>
      <form action="/auth" method="post" className="shrink-0">
        <SidebarTip label="Cerrar sesión">
          <Button type="submit" name="action" value="logout" variant="ghost" size="icon-sm" className="rounded-full text-neutral-400 hover:bg-white/10 hover:text-white" aria-label="Cerrar sesión">
            <LogOut />
          </Button>
        </SidebarTip>
      </form>
    </div>
  );
}

function ShopBadge({ name, slug, logoUrl }: { name: string; slug: string; logoUrl?: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {logoUrl
        ? <img src={logoUrl} alt="" className="size-8 shrink-0 rounded-lg object-cover" />
        : <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand font-display text-sm font-bold text-ink-dark">{name.trim()[0]?.toUpperCase() ?? "V"}</span>}
      <span className="grid min-w-0 text-left group-data-[compact]/sidebar:sr-only">
        <span className="truncate text-sm font-semibold">{name}</span>
        <span className="truncate font-mono text-xs text-neutral-400">/{slug}</span>
      </span>
    </span>
  );
}

function Overview({ shop, go }: { shop: PanelShop; go: (section: Section) => void }) {
  const { locale, t } = useI18n();
  const products = shop.products;
  const published = products.filter((item) => !item.hidden);
  const upcoming = shop.bookings.filter((booking) => booking.editable);
  const currentMonth = shopToday(0, shop.timezone).slice(0, 7);
  const monthOrders = (shop.orders ?? []).filter((o) => o.localMonth === currentMonth && o.status !== "cancelled");
  const monthTotal = monthOrders.reduce((sum, o) => sum + o.totalCents, 0);
  const newOrderCount = (shop.orders ?? []).filter((o) => o.status === "new").length;
  const hasServices = products.some((item) => item.kind === "service");
  const tasks: { done: boolean; title: string; text: string; section: Section; cta: string }[] = [
    { done: published.length > 0, title: t("panel.overview.task1.title"), text: t("panel.overview.task1.text"), section: "catalogo", cta: t("panel.overview.task1.cta") },
    { done: Boolean(shop.description), title: t("panel.overview.task2.title"), text: t("panel.overview.task2.text"), section: "tienda", cta: t("panel.overview.task2.cta") },
    { done: Boolean(shop.whatsapp), title: t("panel.overview.task3.title"), text: t("panel.overview.task3.text"), section: "tienda", cta: t("panel.overview.task3.cta") },
    ...(hasServices ? [{ done: acceptsBookings(shop), title: t("panel.overview.task4.title"), text: t("panel.overview.task4.text"), section: "tienda" as const, cta: t("panel.overview.task4.cta") }] : []),
  ];
  const done = tasks.filter((task) => task.done).length;

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="grid gap-2">
          <p className="font-mono text-xs font-medium tracking-[0.1em] text-brand-ink uppercase">{t("panel.overview.eyebrow")}</p>
          <h1 className="font-display text-4xl leading-[0.95] font-bold tracking-[-0.04em] break-words sm:text-5xl">{shop.name}</h1>
        </div>
        <ShareLink shop={shop} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Package} label={t("panel.overview.published")} value={published.length} hint={products.length - published.length ? (products.length - published.length) + " " + t("panel.overview.hiddenCount") : undefined} onClick={() => go("catalogo")} />
        <Stat
          icon={ShoppingBag}
          label={locale === "en" ? "Orders (month)" : "Pedidos del mes"}
          value={monthOrders.length}
          hint={newOrderCount > 0
            ? `${newOrderCount} ${locale === "en" ? "new" : "nuevos"} · ${price(monthTotal, locale, shop.currency)}`
            : price(monthTotal, locale, shop.currency)}
          onClick={() => go("pedidos")}
        />
        <Stat icon={CalendarDays} label={t("panel.overview.upcoming")} value={upcoming.length} hint={upcoming[0] ? t("panel.overview.next") + " " + formatLocal(upcoming[0].startsAt, true, locale) : undefined} onClick={() => go("agenda")} />
        <Stat icon={MessageCircle} label="WhatsApp" value={shop.whatsapp ? t("panel.overview.connected") : t("panel.overview.noNumber")} hint={shop.whatsapp ? "+" + shop.whatsapp : t("panel.overview.addInShop")} onClick={() => go("tienda")} />
      </div>

      {shop.analytics && (
        <AnalyticsCard shop={shop} />
      )}

      {done < tasks.length && (
        <section className="grid gap-5 rounded-2xl border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid gap-1">
              <h2 className="font-display text-xl font-semibold tracking-tight">{t("panel.overview.firstSteps")}</h2>
              <p className="text-sm text-muted-foreground">{t("panel.overview.firstStepsDesc")}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium">{done} {t("panel.overview.of")} {tasks.length}</span>
              <span className="h-2 w-28 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-success transition-all" style={{ width: (done / tasks.length) * 100 + "%" }} />
              </span>
            </div>
          </div>
          <ol className="grid gap-2">
            {tasks.map((task) => (
              <li key={task.title} className={cn("flex items-center gap-4 rounded-xl border p-3.5", task.done && "bg-muted/40")}>
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-full border-2", task.done ? "border-success bg-success text-white" : "border-dashed border-muted-foreground/40")}>
                  {task.done && <Check className="size-4" strokeWidth={3} />}
                </span>
                <span className="grid min-w-0 flex-1">
                  <span className={cn("font-medium", task.done && "text-muted-foreground line-through")}>{task.title}</span>
                  <span className="text-sm text-muted-foreground">{task.text}</span>
                </span>
                {!task.done && (
                  <Button variant="outline" size="sm" className="shrink-0 rounded-full" onClick={() => go(task.section)}>
                    {task.cta} <ArrowRight />
                  </Button>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <QuickLink icon={Plus} title={t("panel.overview.newItem")} text={t("panel.overview.newItemDesc")} onClick={() => go("catalogo")} />
        <QuickLink icon={Store} title={t("panel.overview.customize")} text={t("panel.overview.customizeDesc")} onClick={() => go("tienda")} />
      </div>
    </div>
  );
}

function formatDelta(current: number, prev: number | undefined): { label: string; positive: boolean } | null {
  if (prev === undefined || (prev === 0 && current === 0)) return null;
  if (prev === 0) return { label: "+100%", positive: true };
  const pct = Math.round(((current - prev) / prev) * 100);
  if (pct === 0) return { label: "0%", positive: true };
  return { label: `${pct > 0 ? "+" : ""}${pct}%`, positive: pct > 0 };
}

function sourceLabel(src: string, en: boolean) {
  switch (src) {
    case "direct": return en ? "Direct" : "Directo";
    case "qr": return en ? "QR Code" : "Código QR";
    case "instagram": return "Instagram";
    case "tiktok": return "TikTok";
    case "facebook": return "Facebook";
    case "whatsapp": return "WhatsApp";
    case "google": return "Google";
    default: return src;
  }
}

function AnalyticsCard({ shop }: { shop: PanelShop }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const a = shop.analytics;
  if (!a) return null;
  const daily = a.daily ?? [];
  const maxDaily = Math.max(1, ...daily.map((d) => d.views));
  const sources = a.sources ?? [];
  const totalSourceViews = Math.max(1, sources.reduce((sum, s) => sum + s.views, 0));

  const metrics = [
    { label: en ? "Shop visits" : "Visitas", value: String(a.views30d), delta: formatDelta(a.views30d, a.prevViews30d) },
    { label: en ? "Item views" : "Fichas vistas", value: String(a.productViews30d), delta: formatDelta(a.productViews30d, a.prevProductViews30d) },
    { label: en ? "WhatsApp clicks" : "Clics WhatsApp", value: String(a.whatsappClicks30d), delta: formatDelta(a.whatsappClicks30d, a.prevWhatsappClicks30d) },
    {
      label: en ? "Conversion" : "Conversión",
      value: `${(a.conversionRate30d ?? 0).toFixed(1)}%`,
      delta: a.prevConversionRate30d !== undefined ? formatDelta(a.conversionRate30d ?? 0, a.prevConversionRate30d) : null,
    },
  ];

  return (
    <section className="grid gap-5 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
          <TrendingUp className="size-4 text-brand-ink" />
          {en ? "Storefront activity" : "Actividad de tu tienda"}
        </h2>
        <span className="font-mono text-xs text-muted-foreground">
          {en ? "Last 30 days vs prior 30d" : "Últimos 30 días vs 30d previos"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map((m) => (
          <div key={m.label} className="grid gap-1 rounded-xl bg-muted/50 p-3.5">
            <span className="text-xs text-muted-foreground">{m.label}</span>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold">{m.value}</span>
              {m.delta && (
                <span className={cn("font-mono text-xs font-medium", m.delta.positive ? "text-emerald-700" : "text-destructive")}>
                  {m.delta.label}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 border-t pt-4 lg:grid-cols-2">
        {daily.length > 0 && (
          <div className="grid gap-2">
            <div className="flex items-baseline justify-between">
              <p className="text-xs font-medium text-muted-foreground">
                {en ? "Daily visits (last 14 days)" : "Visitas diarias (últimos 14 días)"}
              </p>
              <span className="font-mono text-[11px] text-muted-foreground">
                {daily[0]?.date.slice(5)} – {daily[daily.length - 1]?.date.slice(5)}
              </span>
            </div>
            <div className="flex h-24 items-end gap-1 rounded-xl bg-muted/30 p-2.5">
              {daily.map((d) => (
                <div key={d.date} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.date}: ${d.views} ${en ? "visits" : "visitas"}, ${d.clicks} WA, ${d.bookings} ${en ? "bookings" : "citas"}`}>
                  <div
                    className="w-full rounded-t bg-brand/85 transition-all group-hover:bg-brand"
                    style={{ height: `${Math.max(d.views > 0 ? 10 : 3, Math.round((d.views / maxDaily) * 100))}%` }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid content-start gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            {en ? "Traffic sources (30d)" : "Origen de visitas (30 días)"}
          </p>
          {sources.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {en ? "Share your link with ?utm_source=instagram or use your QR code to see attribution." : "Compartí tu enlace con ?utm_source=instagram o usá tu código QR para ver de dónde vienen tus visitas."}
            </p>
          ) : (
            <ul className="grid gap-2 text-xs">
              {sources.map((s) => {
                const pct = Math.round((s.views / totalSourceViews) * 100);
                return (
                  <li key={s.source} className="grid gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{sourceLabel(s.source, en)}</span>
                      <span className="font-mono text-muted-foreground">{s.views} ({pct}%)</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-foreground/70" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {a.topItems.length > 0 && (
        <div className="grid gap-2 border-t pt-3">
          <p className="text-xs font-medium text-muted-foreground">
            {en ? "Most viewed items" : "Fichas más vistas"}
          </p>
          <ul className="grid gap-1.5 text-sm">
            {a.topItems.map((entry) => {
              const name = shop.products.find((p) => p.slug === entry.slug)?.name ?? entry.slug;
              return (
                <li key={entry.slug} className="flex items-center justify-between gap-3">
                  <span className="truncate font-medium">{name}</span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">{entry.views}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

function Stat({ icon: Icon, label, value, hint, onClick }: { icon: LucideIcon; label: string; value: string | number; hint?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="grid gap-3 rounded-2xl border bg-card p-5 text-left transition hover:border-foreground/20 hover:shadow-sm">
      <span className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className="size-4" /> {label}</span>
      <span className="font-display text-3xl font-bold tracking-tight">{value}</span>
      {hint && <span className="truncate text-xs text-muted-foreground">{hint}</span>}
    </button>
  );
}

function QuickLink({ icon: Icon, title, text, onClick }: { icon: LucideIcon; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group flex items-center gap-4 rounded-2xl border bg-card p-5 text-left transition hover:border-foreground/20">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-brand-ink"><Icon className="size-5" /></span>
      <span className="grid flex-1">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted-foreground">{text}</span>
      </span>
      <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground" />
    </button>
  );
}

function ShareLink({ shop }: { shop: PanelShop }) {
  const slug = shop.slug;
  const [copied, copy] = useCopied();
  const [qrOpen, setQrOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [qrPng, setQrPng] = useState("");
  const [qrSvg, setQrSvg] = useState("");
  const { locale, t } = useI18n();
  const en = locale === "en";
  const path = "/tienda/" + slug;

  useEffect(() => {
    if (!qrOpen) return;
    let cancelled = false;
    const url = window.location.origin + path + "?utm_source=qr";
    void import("qrcode").then(({ default: QRCode }) => {
      if (cancelled) return;
      void QRCode.toDataURL(url, { width: 640, margin: 2 }).then((v) => !cancelled && setQrPng(v)).catch(() => undefined);
      void QRCode.toString(url, { type: "svg", margin: 2 }).then((v) => !cancelled && setQrSvg(v)).catch(() => undefined);
    });
    return () => { cancelled = true; };
  }, [qrOpen, path]);

  const downloadFile = (href: string, filename: string) => {
    const a = document.createElement("a");
    a.href = href;
    a.download = filename;
    a.click();
  };

  return (
    <div className="flex w-full flex-col gap-2 rounded-2xl border bg-card p-2 sm:h-11 sm:w-auto sm:flex-row sm:items-center sm:gap-1 sm:rounded-full sm:py-0 sm:pr-1 sm:pl-4">
      <div className="flex min-w-0 items-center justify-between gap-2 px-2 pt-0.5 sm:px-0 sm:pt-0">
        <span className="min-w-0 flex-1 truncate font-mono text-sm">{path}</span>
        <Button type="button" variant="ghost" size="sm" className="shrink-0 rounded-full sm:hidden" onClick={() => void copy(window.location.origin + path)}>
          {copied ? <Check className="text-success" /> : <Copy />} {copied ? t("common.copied") : t("common.copy")}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button type="button" variant="ghost" size="sm" className="hidden rounded-full sm:inline-flex" onClick={() => void copy(window.location.origin + path)}>
          {copied ? <Check className="text-success" /> : <Copy />} {copied ? t("common.copied") : t("common.copy")}
        </Button>
        <Button type="button" variant="ghost" size="sm" className="flex-1 rounded-full sm:flex-initial" onClick={() => setQrOpen(true)} aria-label="QR Code">
          <QrCode /> QR
        </Button>
        <Button type="button" variant="ghost" size="sm" className="flex-1 rounded-full sm:flex-initial" onClick={() => setStoryOpen(true)}>
          <Sparkles /> {en ? "Story" : "Historia"}
        </Button>
        <Button asChild size="sm" className="flex-1 rounded-full sm:flex-initial">
          <a href={path} target="_blank" rel="noreferrer">{t("common.open")} <ArrowUpRight /></a>
        </Button>
      </div>
      <Sheet open={qrOpen} onOpenChange={setQrOpen}>
        <SheetContent className="flex flex-col gap-5 p-6">
          <div className="grid gap-1">
            <SheetTitle>{en ? "Storefront QR Code" : "Código QR de tu tienda"}</SheetTitle>
            <p className="text-sm text-muted-foreground">
              {en ? "Print it or share it so customers can open your catalog instantly." : "Imprimilo o compartilo para que tus clientes abran tu catálogo al instante."}
            </p>
          </div>
          <div className="grid place-items-center rounded-2xl border bg-white p-6">
            {qrPng ? <img src={qrPng} alt={`QR ${path}`} className="size-60" /> : <div className="size-60 animate-pulse rounded-xl bg-muted" />}
          </div>
          <p className="truncate text-center font-mono text-xs text-muted-foreground">{path}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" disabled={!qrPng} className="rounded-full" onClick={() => downloadFile(qrPng, `${slug}-qr.png`)}>
              <Download /> PNG
            </Button>
            <Button
              type="button" variant="outline" disabled={!qrSvg} className="rounded-full"
              onClick={() => {
                const url = URL.createObjectURL(new Blob([qrSvg], { type: "image/svg+xml" }));
                downloadFile(url, `${slug}-qr.svg`);
                URL.revokeObjectURL(url);
              }}
            >
              <Download /> SVG
            </Button>
          </div>
          <Button
            type="button" variant="secondary" className="rounded-full"
            onClick={() => { setQrOpen(false); setStoryOpen(true); }}
          >
            <Sparkles /> {en ? "Download Story card (9:16)" : "Descargar tarjeta para historia (9:16)"}
          </Button>
        </SheetContent>
      </Sheet>
      {storyOpen && (
        <Suspense fallback={null}>
          <StoryCardSheet shop={shop} open={storyOpen} onOpenChange={setStoryOpen} />
        </Suspense>
      )}
    </div>
  );
}
