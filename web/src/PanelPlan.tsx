import { Check, Crown, Loader2, Sparkles } from "lucide-react";
import { useI18n } from "./i18n";
import type { PanelShop } from "./panel";
import { SectionHead, usePanelAction } from "./PanelForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PanelPlan({ shop }: { shop: PanelShop }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const isPro = shop.plan === "pro";
  const { run, pending } = usePanelAction();

  const freeFeatures = en
    ? [
        "Unlimited products & services with variants",
        "WhatsApp cart, coupons & order inbox (last 30 days)",
        "Online booking agenda (1 specialist)",
        "30-day basic storefront metrics",
        "QR code & 9:16 Story cards",
      ]
    : [
        "Productos y servicios ilimitados con variantes",
        "Carrito WhatsApp, cupones y bandeja de pedidos (últimos 30 días)",
        "Agenda de reservas en línea (1 especialista)",
        "Métricas básicas de los últimos 30 días",
        "Código QR y tarjetas 9:16 para historias",
      ];

  const proFeatures = en
    ? [
        "Remove Vitrina branding from your storefront footer",
        "Multi-specialist agenda (up to 20 stylists / stations)",
        "Automatic email reminders for appointments",
        "Full order history (no 30-day cutoff)",
        "Actionable analytics: 14-day trend, period comparison & traffic sources (UTM / IG / TikTok / QR)",
      ]
    : [
        "Quitar la marca de Vitrina del pie de tu tienda",
        "Agenda con múltiples especialistas (hasta 20 personas o estaciones)",
        "Recordatorios automáticos de citas por correo",
        "Historial completo de pedidos (sin límite de 30 días)",
        "Analítica avanzada: tendencia de 14 días, comparativa y origen de visitas (UTM / IG / TikTok / QR)",
      ];

  function switchPlan(next: "free" | "pro") {
    void run(
      { action: "cambiar-plan", shopSlug: shop.slug, plan: next },
      next === "pro"
        ? (en ? "Pro plan activated!" : "¡Plan Pro activado!")
        : (en ? "Switched to Free plan" : "Cambiado al plan Gratis"),
    );
  }

  return (
    <div className="grid gap-6">
      <SectionHead
        label={en ? "Subscription" : "Suscripción"}
        title={en ? "Shop plan" : "Plan de tu tienda"}
        text={en
          ? "Unlock white-label branding, multi-specialist scheduling, email reminders, full order history, and advanced analytics."
          : "Desbloqueá marca propia, agenda multi-especialista, recordatorios por correo, historial completo de pedidos y analítica avanzada."}
      />

      <div className="grid gap-5 md:grid-cols-2">
        <div className={cn("flex flex-col gap-5 rounded-2xl border bg-card p-6", !isPro && "ring-2 ring-foreground/15")}>
          <div className="flex items-start justify-between gap-3">
            <div className="grid gap-1">
              <h2 className="font-display text-2xl font-bold">{en ? "Free" : "Gratis"}</h2>
              <p className="text-sm text-muted-foreground">
                {en ? "Everything you need to launch and sell on WhatsApp." : "Todo lo necesario para lanzar y vender por WhatsApp."}
              </p>
            </div>
            {!isPro && <Badge variant="secondary">{en ? "Current" : "Actual"}</Badge>}
          </div>
          <p className="font-display text-3xl font-bold">$0<span className="text-sm font-normal text-muted-foreground"> / {en ? "month" : "mes"}</span></p>
          <ul className="grid gap-2.5 text-sm">
            {freeFeatures.map((feat) => (
              <li key={feat} className="flex items-start gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-2">
            {isPro ? (
              <Button type="button" variant="outline" className="w-full rounded-full" disabled={pending} onClick={() => switchPlan("free")}>
                {pending && <Loader2 className="animate-spin" />}
                {en ? "Switch to Free" : "Cambiar a Gratis"}
              </Button>
            ) : (
              <Button type="button" variant="secondary" className="w-full rounded-full" disabled>
                {en ? "Active plan" : "Plan activo"}
              </Button>
            )}
          </div>
        </div>

        <div className={cn("flex flex-col gap-5 rounded-2xl border bg-card p-6", isPro ? "border-brand ring-2 ring-brand/40" : "border-foreground/20")}>
          <div className="flex items-start justify-between gap-3">
            <div className="grid gap-1">
              <h2 className="flex items-center gap-2 font-display text-2xl font-bold">
                <Crown className="size-5 text-brand-ink" /> Pro
              </h2>
              <p className="text-sm text-muted-foreground">
                {en ? "For growing brands and service teams that want deeper insights." : "Para marcas y equipos de servicios que buscan crecer con datos."}
              </p>
            </div>
            {isPro && <Badge className="bg-brand text-ink-dark hover:bg-brand">{en ? "Active" : "Activo"}</Badge>}
          </div>
          <p className="font-display text-3xl font-bold">$12<span className="text-sm font-normal text-muted-foreground"> / {en ? "month" : "mes"}</span></p>
          <ul className="grid gap-2.5 text-sm">
            {proFeatures.map((feat) => (
              <li key={feat} className="flex items-start gap-2.5">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-ink" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-2">
            {isPro ? (
              <Button type="button" variant="secondary" className="w-full rounded-full" disabled>
                {en ? "Pro is active" : "Plan Pro activo"}
              </Button>
            ) : (
              <Button type="button" className="w-full rounded-full bg-brand text-ink-dark hover:bg-[#ffb088]" disabled={pending} onClick={() => switchPlan("pro")}>
                {pending ? <Loader2 className="animate-spin" /> : <Crown className="size-4" />}
                {en ? "Activate Pro" : "Activar plan Pro"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
