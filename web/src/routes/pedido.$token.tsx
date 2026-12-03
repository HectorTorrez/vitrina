import { useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, Check, CircleX, MessageCircle, Package, PackageCheck, ReceiptText, Truck } from "lucide-react";
import { paymentMethodLabel, price } from "../catalog";
import { formatLocal } from "../booking";
import { useI18n, type Locale } from "../i18n";
import { getPublicOrder, type OrderStatus, type PublicOrder } from "../orders";
import { useShopRealtime } from "../realtime";
import { ReviewForm } from "../ReviewForm";
import { noIndex } from "../seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/pedido/$token")({
  loader: async ({ params }) => {
    const order = await getPublicOrder({ data: params.token });
    if (!order) throw notFound();
    return order;
  },
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `Pedido ${loaderData.code} · ${loaderData.shopName}` : "Mi pedido · Vitrina" },
      noIndex,
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: OrderPage,
});

const steps: { status: Exclude<OrderStatus, "cancelled">; es: string; en: string; hintEs: string; hintEn: string }[] = [
  { status: "new", es: "Recibido", en: "Received", hintEs: "La tienda recibió tu pedido.", hintEn: "The shop received your order." },
  { status: "confirmed", es: "Confirmado", en: "Confirmed", hintEs: "La tienda confirmó tu pedido y lo está preparando.", hintEn: "The shop confirmed your order and is preparing it." },
  { status: "delivered", es: "Entregado", en: "Delivered", hintEs: "¡Listo! Tu pedido fue entregado.", hintEn: "Done! Your order was delivered." },
];

function StatusSteps({ status, en }: { status: OrderStatus; en: boolean }) {
  if (status === "cancelled") {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
        <CircleX className="size-4 shrink-0" />
        {en ? "This order was cancelled. Write to the shop if you have questions." : "Este pedido fue cancelado. Escribile a la tienda si tenés dudas."}
      </p>
    );
  }
  const current = steps.findIndex((s) => s.status === status);
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label={en ? "Order progress" : "Progreso del pedido"}>
      {steps.map((step, index) => {
        const done = index <= current;
        return (
          <li key={step.status} aria-current={index === current ? "step" : undefined} className="grid gap-2">
            <span className={cn("h-1.5 rounded-full", done ? "bg-emerald-500" : "bg-muted")} />
            <span className={cn("flex items-center gap-1 text-xs font-semibold", done ? "text-foreground" : "text-muted-foreground")}>
              {done && <Check className="size-3.5 text-emerald-600" strokeWidth={3} aria-hidden="true" />}
              {en ? step.en : step.es}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function OrderPage() {
  const initial = Route.useLoaderData();
  const { locale: appLocale } = useI18n();
  const locale: Locale = initial.shopLocale === "en" || initial.shopLocale === "es" ? initial.shopLocale : appLocale;
  const en = locale === "en";
  const [order, setOrder] = useState<PublicOrder>(initial);
  const money = (cents: number) => price(cents, locale, order.shopCurrency || "USD");

  useShopRealtime(order.shopSlug, (event) => {
    if (!event.topics.includes("orders")) return;
    void getPublicOrder({ data: order.token }).then((fresh) => {
      if (fresh) setOrder(fresh);
    }).catch(() => {});
  });

  const step = steps.find((s) => s.status === order.status);
  const waHref = order.shopWhatsapp
    ? `https://wa.me/${order.shopWhatsapp}?text=${encodeURIComponent(
        en ? `Hi ${order.shopName}, I'm writing about my order ${order.code}.` : `Hola ${order.shopName}, te escribo por mi pedido ${order.code}.`,
      )}`
    : null;

  return (
    <div className="min-h-dvh bg-canvas px-4 py-8 text-foreground sm:px-6">
      <main className="mx-auto grid max-w-xl gap-6">
        <Link
          to="/tienda/$shop" params={{ shop: order.shopSlug }}
          className="inline-flex h-9 w-fit items-center gap-1.5 rounded-full pr-3 pl-2 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {order.shopName}
        </Link>

        <div className="grid gap-5 rounded-3xl border bg-card p-6 shadow-xs">
          <div className="grid gap-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              <ReceiptText className="size-3.5" /> {en ? "Order" : "Pedido"}
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-tight">{order.code}</h1>
            <p className="text-sm text-muted-foreground">
              {order.shopName} · <span className="capitalize">{formatLocal(order.createdAt, true, locale)}</span>
            </p>
          </div>

          <div className="grid gap-2.5">
            <StatusSteps status={order.status} en={en} />
            {step && <p role="status" className="text-sm text-muted-foreground">{en ? step.hintEn : step.hintEs}</p>}
          </div>

          <ul className="grid gap-2 border-t pt-4" aria-label={en ? "Items" : "Productos"}>
            {order.items.map((item, index) => {
              const choices = Object.entries(item.choices ?? {}).map(([k, v]) => `${k}: ${v}`).join(", ");
              return (
                <li key={item.slug + index} className="flex items-start justify-between gap-3 text-sm">
                  <span className="grid gap-0.5">
                    <span className="font-medium">{item.quantity}× {item.name}</span>
                    {choices && <span className="text-xs text-muted-foreground">{choices}</span>}
                  </span>
                  <span className="shrink-0 font-mono">{money(item.unitPriceCents * item.quantity)}</span>
                </li>
              );
            })}
          </ul>

          <dl className="grid gap-1.5 rounded-2xl bg-muted/50 p-4 text-sm">
            {(order.discountCents > 0 || order.deliveryFeeCents > 0) && (
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Subtotal</dt><dd className="font-mono">{money(order.subtotalCents)}</dd></div>
            )}
            {order.discountCents > 0 && (
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">{en ? "Discount" : "Descuento"} ({order.couponCode})</dt><dd className="font-mono">−{money(order.discountCents)}</dd></div>
            )}
            {order.deliveryFeeCents > 0 && (
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">{en ? "Delivery" : "Envío"}</dt><dd className="font-mono">{money(order.deliveryFeeCents)}</dd></div>
            )}
            <div className="flex justify-between gap-2 text-base font-semibold"><dt>Total</dt><dd className="font-mono">{money(order.totalCents)}</dd></div>
          </dl>

          {(order.deliveryMethod || order.paymentMethod || order.notes) && (
            <dl className="grid gap-2 text-sm">
              {order.deliveryMethod && (
                <div>
                  <dt className="sr-only">{en ? "Delivery" : "Entrega"}</dt>
                  <dd className="flex items-start gap-2">
                    {order.deliveryMethod === "pickup"
                      ? <Package className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      : <Truck className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    <span>
                      {order.deliveryMethod === "pickup" ? (en ? "Store pickup" : "Retiro en local") : (en ? "Home delivery" : "Envío a domicilio")}
                      {order.deliveryAddress && <span className="block text-muted-foreground">{order.deliveryAddress}</span>}
                    </span>
                  </dd>
                </div>
              )}
              {order.paymentMethod && (
                <div>
                  <dt className="sr-only">{en ? "Payment" : "Pago"}</dt>
                  <dd className="flex items-start gap-2">
                    <PackageCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {paymentMethodLabel(order.paymentMethod, locale)}
                  </dd>
                </div>
              )}
              {order.notes && (
                <div className="border-t pt-2">
                  <dt className="text-xs font-medium text-muted-foreground">{en ? "Notes" : "Notas"}</dt>
                  <dd className="mt-0.5">{order.notes}</dd>
                </div>
              )}
            </dl>
          )}

          {waHref && (
            <a href={waHref} target="_blank" rel="noreferrer"
              className="inline-flex h-10 w-fit items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition hover:bg-muted">
              <MessageCircle className="size-4" /> {en ? "Message the shop" : "Escribir a la tienda"}
            </a>
          )}

          {order.canReview && (
            <ReviewForm
              kind="order" token={order.token} shopName={order.shopName} review={order.review} locale={locale}
              onSaved={(review) => setOrder((o) => ({ ...o, review }))}
            />
          )}
        </div>
        <p className="text-center text-xs text-muted-foreground">
          {en ? "Keep this link to check your order. Anyone with it can see this page." : "Guardá este enlace para consultar tu pedido. Quien lo tenga puede ver esta página."}
        </p>
      </main>
    </div>
  );
}
