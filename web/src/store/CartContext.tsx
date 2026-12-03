import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, Copy, CreditCard, Loader2, Minus, Plus, ReceiptText, ShoppingBag, Store, Tag, Trash2, Truck, X } from "lucide-react";
import { useFormGuard } from "../formGuard";
import { recentOrders, rememberOrder, type RecentOrder } from "../recentOrders";
import { trackEvent } from "../analytics";
import { isProductAvailable, paymentMethodLabel, price, type Product, type Shop } from "../catalog";
import { mediaVariant } from "../media";
import { useI18n } from "../i18n";
import { createOrder, validateCoupon, type CouponValidationResult } from "../orders";
import { buttonRadiusClass, primaryButtonClass } from "../themes";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useCopied } from "@/lib/useCopied";
import { cn } from "@/lib/utils";
import { WhatsAppIcon } from "./StoreParts";
import { addToCart, cartTotals, changeQuantity, couponBelowMinimum, couponDiscount, deliveryFee, orderTotal, type CartItem } from "./cartLogic";

export type { CartItem };

interface CartContextValue {
  slug: string;
  items: CartItem[];
  count: number;
  totalCents: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  addProduct: (product: Product, choices: Record<string, string>, opts?: { openDrawer?: boolean }) => void;
  updateQty: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function storageKey(shopSlug: string) {
  return "vitrina_cart_" + shopSlug;
}

export function CartProvider({ shop, slug, children }: { shop: Shop; slug: string; children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [open, setOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey(slug));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setItems(parsed);
      } else {
        setItems([]);
      }
    } catch {
      setItems([]);
    }
    setHydrated(true);
  }, [slug]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (items.length === 0) window.localStorage.removeItem(storageKey(slug));
      else window.localStorage.setItem(storageKey(slug), JSON.stringify(items));
    } catch {
    }
  }, [items, slug, hydrated]);

  const value = useMemo<CartContextValue>(() => ({
    slug,
    items,
    ...cartTotals(items),
    open,
    setOpen,
    addProduct: (product, choices, opts) => {
      if (!isProductAvailable(product)) return;
      setItems((current) => addToCart(current, product, choices));
      if (opts?.openDrawer !== false) setOpen(true);
    },
    updateQty: (key, delta) => setItems((current) => changeQuantity(current, key, delta, shop.products)),
    removeItem: (key) => setItems((current) => current.filter((item) => item.key !== key)),
    clear: () => setItems([]),
  }), [slug, items, open, shop.products]);

  return (
    <CartContext.Provider value={value}>
      {children}
      <CartDrawer shop={shop} slug={slug} />
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}

export function CartTriggerButton({ style }: { style?: Shop["style"] }) {
  const cart = useCart();
  const { locale } = useI18n();
  const [hasPastOrders, setHasPastOrders] = useState(false);
  const slug = cart?.slug;
  const count = cart?.count ?? 0;
  useEffect(() => {
    if (slug) setHasPastOrders(recentOrders(slug).length > 0);
  }, [slug, count]);
  if (!cart || (cart.count === 0 && !hasPastOrders)) return null;
  return (
    <button
      type="button"
      onClick={() => cart.setOpen(true)}
      aria-label={locale === "en" ? "Open bag" : "Abrir carrito"}
      className={cn(
        "relative inline-flex h-9 items-center gap-1.5 border border-store-rule bg-store-surface/80 px-3 text-sm font-medium text-store-ink transition active:scale-95 hover:border-store-ink",
        buttonRadiusClass(style?.radius),
      )}
    >
      <ShoppingBag className="size-4" />
      {cart.count > 0 && <span className="font-mono text-xs font-semibold">{cart.count}</span>}
    </button>
  );
}

export function FloatingCartBar({ shop }: { shop: Pick<Shop, "currency" | "style"> }) {
  const cart = useCart();
  const { locale } = useI18n();
  const en = locale === "en";
  if (!cart || cart.count === 0 || cart.open) return null;
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-30 flex justify-center">
      <button
        type="button"
        onClick={() => cart.setOpen(true)}
        className={cn(
          "pointer-events-auto flex h-13 w-full max-w-md items-center justify-between gap-3 bg-store-accent px-4 text-sm font-semibold text-store-accent-ink shadow-[0_12px_32px_rgb(0_0_0/0.22)] transition active:scale-[0.98] hover:opacity-95",
          buttonRadiusClass(shop.style?.radius),
        )}
      >
        <span className="flex items-center gap-2.5">
          <span className="grid min-w-6 place-items-center rounded-full bg-store-accent-ink/15 px-2 py-0.5 font-mono text-xs font-bold">
            {cart.count}
          </span>
          <span>{en ? "View bag" : "Ver pedido"}</span>
        </span>
        <span className="font-mono text-sm font-bold">
          {price(cart.totalCents, locale, shop.currency)}
        </span>
      </button>
    </div>
  );
}

interface SubmittedOrder {
  code: string;
  path: string;
  message: string;
  whatsappUrl?: string;
}

function CartDrawer({ shop, slug }: { shop: Shop; slug: string }) {
  const cart = useCart();
  const { locale } = useI18n();
  const en = locale === "en";
  const currency = shop.currency || "USD";
  const [copied, copy] = useCopied();

  const deliveryCfg = shop.delivery;
  const pickupEnabled = Boolean(deliveryCfg?.pickupEnabled);
  const deliveryEnabled = Boolean(deliveryCfg?.deliveryEnabled);
  const paymentMethods = shop.paymentMethods ?? [];

  const defaultDelivery: "" | "pickup" | "delivery" =
    deliveryEnabled && !pickupEnabled ? "delivery" : pickupEnabled && !deliveryEnabled ? "pickup" : deliveryEnabled ? "delivery" : "";

  const [deliveryMethod, setDeliveryMethod] = useState<"" | "pickup" | "delivery">(defaultDelivery);
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<string>(paymentMethods.length === 1 ? paymentMethods[0] : "");
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResult | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedOrder | null>(null);
  const { honeypot, guard } = useFormGuard();
  const [pastOrders, setPastOrders] = useState<RecentOrder[]>([]);
  useEffect(() => {
    if (cart?.open) setPastOrders(recentOrders(slug));
  }, [cart?.open, slug]);

  useEffect(() => {
    setDeliveryMethod(defaultDelivery);
  }, [defaultDelivery]);

  useEffect(() => {
    if (paymentMethods.length === 1) setPaymentMethod(paymentMethods[0]);
    else if (paymentMethod && !paymentMethods.includes(paymentMethod)) setPaymentMethod("");
  }, [paymentMethods.join("|")]);

  if (!cart) return null;

  const subtotalCents = cart.totalCents;
  const discountCents = couponDiscount(appliedCoupon, subtotalCents);
  const couponBelowMin = couponBelowMinimum(appliedCoupon, subtotalCents);
  const deliveryFeeCents = deliveryFee(deliveryMethod, deliveryCfg);
  const finalTotalCents = orderTotal(subtotalCents, discountCents, deliveryFeeCents);

  function buildOrderMessage(orderCode?: string, orderUrl?: string) {
    const lines: string[] = [];
    if (orderCode) {
      lines.push(en ? `Hi ${shop.name}, here is my order ${orderCode}:` : `Hola ${shop.name}, te envío mi pedido ${orderCode}:`);
    } else {
      lines.push(en ? `Hi ${shop.name}, I'd like to order:` : `Hola ${shop.name}, quisiera pedir:`);
    }
    for (const item of cart!.items) {
      const opts = Object.entries(item.choices).map(([k, v]) => `${k}: ${v}`).join(", ");
      const lineTotal = price(item.unitPriceCents * item.quantity, locale, currency);
      lines.push(`• ${item.quantity}x ${item.name}${opts ? ` (${opts})` : ""} — ${lineTotal}`);
    }
    lines.push("");
    if (discountCents > 0 && appliedCoupon) {
      lines.push(`${en ? "Subtotal" : "Subtotal"} · ${price(subtotalCents, locale, currency)}`);
      lines.push(`${en ? "Discount" : "Descuento"} (${appliedCoupon.code}) · -${price(discountCents, locale, currency)}`);
    }
    if (deliveryMethod === "pickup") {
      lines.push(`${en ? "Delivery" : "Entrega"} · ${en ? "Store pickup" : "Retiro en local"}`);
    } else if (deliveryMethod === "delivery") {
      const feeText = deliveryCfg?.deliveryFeeMode === "free"
        ? (en ? "Free" : "Gratis")
        : deliveryCfg?.deliveryFeeMode === "fixed" && deliveryFeeCents > 0
          ? price(deliveryFeeCents, locale, currency)
          : (en ? "To be arranged" : "A coordinar");
      lines.push(`${en ? "Delivery" : "Entrega"} · ${en ? "Home delivery" : "Envío a domicilio"} (${feeText})`);
      if (deliveryAddress.trim()) {
        lines.push(`${en ? "Address" : "Dirección"} · ${deliveryAddress.trim()}`);
      }
    }
    if (paymentMethod) {
      lines.push(`${en ? "Payment" : "Pago"} · ${paymentMethodLabel(paymentMethod, locale)}`);
    }
    if (customerName.trim()) {
      lines.push(`${en ? "Name" : "Nombre"} · ${customerName.trim()}`);
    }
    if (notes.trim()) {
      lines.push(`${en ? "Notes" : "Notas"} · ${notes.trim()}`);
    }
    lines.push(`Total · ${price(finalTotalCents, locale, currency)}`);
    if (orderUrl) {
      lines.push("");
      lines.push(`${en ? "Order status" : "Estado del pedido"} · ${orderUrl}`);
    }
    return lines.join("\n");
  }

  async function applyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!code || checkingCoupon) return;
    setCheckingCoupon(true);
    setCouponError(null);
    const res = await validateCoupon({ data: { shop: slug, code, subtotalCents } });
    setCheckingCoupon(false);
    if (!res.ok) {
      setCouponError(res.error);
      setAppliedCoupon(null);
      return;
    }
    setAppliedCoupon(res.coupon);
    setCouponInput("");
  }

  async function handleCheckout() {
    if (submitting || cart!.items.length === 0) return;
    setSubmitting(true);
    setSubmitError(null);
    const res = await createOrder({
      data: {
        shop: slug,
        customerName: customerName.trim(),
        deliveryMethod,
        deliveryAddress: deliveryMethod === "delivery" ? deliveryAddress.trim() : "",
        paymentMethod,
        couponCode: appliedCoupon && !couponBelowMin ? appliedCoupon.code : "",
        notes: notes.trim(),
        items: cart!.items.map((item) => ({
          slug: item.slug,
          quantity: item.quantity,
          choices: item.choices,
        })),
        guard: guard(),
      },
    });
    setSubmitting(false);
    if (!res.ok) {
      setSubmitError(res.error);
      return;
    }
    const path = "/pedido/" + res.order.token;
    rememberOrder(slug, { code: res.order.code, token: res.order.token });
    const finalMessage = buildOrderMessage(res.order.code, shop.origin + path);
    const whatsappUrl = shop.whatsapp
      ? "https://wa.me/" + shop.whatsapp + "?text=" + encodeURIComponent(finalMessage)
      : undefined;
    if (whatsappUrl) {
      trackEvent(slug, "whatsapp_click");
      window.open(whatsappUrl, "_blank", "noopener,noreferrer");
    }
    setSubmitted({ code: res.order.code, path, message: finalMessage, whatsappUrl });
    cart!.clear();
    setAppliedCoupon(null);
    setNotes("");
  }

  return (
    <Sheet open={cart.open} onOpenChange={(next) => { cart.setOpen(next); if (!next) { setSubmitError(null); if (cart.items.length === 0) setSubmitted(null); } }}>
      <SheetContent className="flex flex-col p-0">
        <div className="border-b px-6 py-5">
          <SheetTitle className="flex items-center gap-2">
            <ShoppingBag className="size-5" /> {en ? "Your bag" : "Tu pedido"} {cart.count > 0 && `(${cart.count})`}
          </SheetTitle>
          <SheetDescription>
            {en ? "Review your items and send your order via WhatsApp." : "Revisá tus productos y enviá tu pedido por WhatsApp."}
          </SheetDescription>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {submitted && cart.items.length === 0 ? (
            <div className="grid gap-4 py-4">
              <div className="grid justify-items-center gap-2 rounded-2xl border bg-muted/40 p-6 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-success/15 text-success">
                  <Check className="size-6" strokeWidth={3} />
                </span>
                <p className="font-display text-xl font-bold">
                  {en ? `Order ${submitted.code} saved` : `Pedido ${submitted.code} registrado`}
                </p>
                <p className="text-sm text-muted-foreground">
                  {submitted.whatsappUrl
                    ? (en ? "If WhatsApp didn't open automatically, tap the button below." : "Si WhatsApp no se abrió automáticamente, tocá el botón de abajo.")
                    : (en ? "Copy your order summary below to share it with the shop." : "Copiá el resumen de tu pedido para enviárselo a la tienda.")}
                </p>
              </div>
              <a
                href={submitted.path}
                className={cn(
                  "flex h-12 items-center justify-center gap-2 border px-5 text-sm font-semibold transition hover:bg-muted",
                  buttonRadiusClass(shop.style?.radius),
                )}
              >
                <ReceiptText className="size-4" />
                {en ? "View my order" : "Ver mi pedido"}
              </a>
              {submitted.whatsappUrl && (
                <a
                  href={submitted.whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    "flex h-12 items-center justify-center gap-2 px-5 text-sm font-semibold transition",
                    buttonRadiusClass(shop.style?.radius),
                    primaryButtonClass(shop.style?.buttonStyle),
                  )}
                >
                  <WhatsAppIcon className="size-5" />
                  {en ? "Open in WhatsApp" : "Abrir en WhatsApp"}
                </a>
              )}
              <div className="grid min-w-0 gap-2">
                <pre className="rounded-xl border bg-muted/40 p-3 font-sans text-xs whitespace-pre-wrap min-w-0 wrap-anywhere text-muted-foreground">{submitted.message}</pre>
                <button
                  type="button"
                  onClick={() => void copy(submitted.message)}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border text-xs font-medium hover:bg-muted"
                >
                  {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                  {copied ? (en ? "Copied" : "Copiado") : (en ? "Copy order message" : "Copiar mensaje")}
                </button>
              </div>
            </div>
          ) : cart.items.length === 0 ? (
            <div className="grid gap-6 py-12">
              <p className="text-center text-sm text-muted-foreground">
                {en ? "Your bag is empty." : "Tu carrito está vacío."}
              </p>
              {pastOrders.length > 0 && (
                <div className="grid gap-2">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{en ? "Your recent orders" : "Tus pedidos recientes"}</p>
                  {pastOrders.map((order) => (
                    <a key={order.token} href={"/pedido/" + order.token}
                      className="flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium transition hover:bg-muted">
                      <span className="flex items-center gap-2"><ReceiptText className="size-4 text-muted-foreground" />{(en ? "Order " : "Pedido ") + order.code}</span>
                      <span className="text-xs text-muted-foreground">{en ? "View status" : "Ver estado"}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-5">
              <ul className="grid gap-3">
                {cart.items.map((item) => {
                  const prod = shop.products.find((p) => p.slug === item.slug);
                  const totalForSlug = cart.items.filter((i) => i.slug === item.slug).reduce((s, i) => s + i.quantity, 0);
                  const atLimit = prod?.stock != null && totalForSlug >= prod.stock;
                  return (
                    <li key={item.key} className="flex items-start gap-3 rounded-xl border bg-card p-3">
                      {item.imageUrl ? (
                        <img src={mediaVariant(item.imageUrl, 160)} alt="" className="size-16 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <span className="grid size-16 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                          <ShoppingBag className="size-5" />
                        </span>
                      )}
                      <div className="grid min-w-0 flex-1 gap-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-semibold">{item.name}</p>
                          <button
                            type="button" onClick={() => cart.removeItem(item.key)}
                            aria-label={en ? "Remove" : "Quitar"}
                            className="-mr-1 grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition active:scale-95 hover:bg-muted hover:text-destructive"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                        {Object.keys(item.choices).length > 0 && (
                          <p className="text-xs text-muted-foreground">
                            {Object.entries(item.choices).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                          </p>
                        )}
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1 rounded-full border p-0.5">
                            <button
                              type="button" onClick={() => cart.updateQty(item.key, -1)}
                              aria-label={en ? "Decrease quantity" : "Disminuir cantidad"}
                              className="grid size-8 place-items-center rounded-full transition active:scale-95 hover:bg-muted"
                            >
                              <Minus className="size-3.5" />
                            </button>
                            <span className="min-w-7 text-center font-mono text-sm font-medium">{item.quantity}</span>
                            <button
                              type="button" disabled={atLimit} onClick={() => cart.updateQty(item.key, 1)}
                              aria-label={en ? "Increase quantity" : "Aumentar cantidad"}
                              className="grid size-8 place-items-center rounded-full transition active:scale-95 hover:bg-muted disabled:opacity-30"
                            >
                              <Plus className="size-3.5" />
                            </button>
                          </div>
                          <span className="font-mono text-sm font-medium">{price(item.unitPriceCents * item.quantity, locale, currency)}</span>
                        </div>
                        {atLimit && prod?.stock != null && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300">
                            {en ? `Max ${prod.stock} available` : `Máximo ${prod.stock} disponibles`}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {(pickupEnabled || deliveryEnabled) && (
                <div className="grid gap-2 border-t pt-4">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {en ? "Delivery method" : "Entrega"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {deliveryEnabled && (
                      <button
                        type="button"
                        onClick={() => setDeliveryMethod("delivery")}
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition",
                          deliveryMethod === "delivery" ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-foreground/40",
                        )}
                      >
                        <Truck className="size-3.5" /> {en ? "Delivery" : "Envío"}
                      </button>
                    )}
                    {pickupEnabled && (
                      <button
                        type="button"
                        onClick={() => setDeliveryMethod("pickup")}
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition",
                          deliveryMethod === "pickup" ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-foreground/40",
                        )}
                      >
                        <Store className="size-3.5" /> {en ? "Pickup" : "Retiro"}
                      </button>
                    )}
                  </div>
                  {deliveryMethod === "pickup" && deliveryCfg?.pickupNote && (
                    <p className="text-xs text-muted-foreground">{deliveryCfg.pickupNote}</p>
                  )}
                  {deliveryMethod === "delivery" && (
                    <div className="grid gap-1.5">
                      {deliveryCfg?.deliveryNote && (
                        <p className="text-xs text-muted-foreground">{deliveryCfg.deliveryNote}</p>
                      )}
                      <input
                        type="text"
                        value={deliveryAddress}
                        maxLength={240}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder={en ? "Delivery address or reference (optional)" : "Dirección o referencia de envío (opcional)"}
                        className="h-11 w-full rounded-xl border bg-background px-3.5 text-base outline-none focus:border-ring sm:h-10 sm:text-sm"
                      />
                    </div>
                  )}
                </div>
              )}

              {paymentMethods.length > 0 && (
                <div className="grid gap-2 border-t pt-4">
                  <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <CreditCard className="size-3.5" /> {en ? "Payment method" : "Método de pago"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {paymentMethods.map((method) => {
                      const active = paymentMethod === method;
                      return (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setPaymentMethod(active ? "" : method)}
                          className={cn(
                            "h-8 rounded-full border px-3 text-xs font-medium transition",
                            active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-foreground/40",
                          )}
                        >
                          {paymentMethodLabel(method, locale)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid gap-2 border-t pt-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <Tag className="size-3.5" /> {en ? "Discount code" : "Cupón de descuento"}
                </p>
                {appliedCoupon ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
                    <span className="font-mono font-semibold">
                      {appliedCoupon.code}
                      <span className="ml-2 font-sans font-normal text-muted-foreground">
                        {appliedCoupon.kind === "percent"
                          ? `-${appliedCoupon.value}%`
                          : `-${price(appliedCoupon.value, locale, currency)}`}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => { setAppliedCoupon(null); setCouponError(null); }}
                      aria-label={en ? "Remove coupon" : "Quitar cupón"}
                      className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      maxLength={24}
                      onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponError(null); }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void applyCoupon(); } }}
                      placeholder={en ? "e.g. IG10" : "Ej. IG10"}
                      className="h-11 min-w-0 flex-1 rounded-xl border bg-background px-3.5 font-mono text-base uppercase outline-none focus:border-ring sm:h-10 sm:text-sm"
                    />
                    <button
                      type="button"
                      disabled={!couponInput.trim() || checkingCoupon}
                      onClick={() => void applyCoupon()}
                      className="h-11 shrink-0 rounded-xl border bg-card px-4 text-sm font-semibold transition active:scale-95 hover:bg-muted disabled:opacity-50 sm:h-10 sm:text-xs"
                    >
                      {checkingCoupon ? <Loader2 className="size-3.5 animate-spin" /> : (en ? "Apply" : "Aplicar")}
                    </button>
                  </div>
                )}
                {couponError && <p className="text-xs text-destructive">{couponError}</p>}
                {couponBelowMin && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    {en
                      ? `Minimum order for this coupon is ${price(appliedCoupon!.minOrderCents, locale, currency)}.`
                      : `El mínimo para este cupón es ${price(appliedCoupon!.minOrderCents, locale, currency)}.`}
                  </p>
                )}
              </div>

              <div className="grid gap-2.5 border-t pt-4">
                <input
                  type="text"
                  value={customerName}
                  maxLength={80}
                  autoComplete="name"
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={en ? "Your name (optional)" : "Tu nombre (opcional)"}
                  className="h-11 w-full rounded-xl border bg-background px-3.5 text-base outline-none focus:border-ring sm:h-10 sm:text-sm"
                />
                <input
                  type="text"
                  value={notes}
                  maxLength={400}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={en ? "Order notes (optional)" : "Notas del pedido (opcional)"}
                  className="h-11 w-full rounded-xl border bg-background px-3.5 text-base outline-none focus:border-ring sm:h-10 sm:text-sm"
                />
              </div>
            </div>
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="grid gap-2.5 border-t bg-card px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            {(discountCents > 0 || deliveryMethod === "delivery") && (
              <div className="grid gap-1 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono">{price(subtotalCents, locale, currency)}</span>
                </div>
                {discountCents > 0 && appliedCoupon && (
                  <div className="flex justify-between text-success">
                    <span>{en ? "Discount" : "Descuento"} ({appliedCoupon.code})</span>
                    <span className="font-mono">-{price(discountCents, locale, currency)}</span>
                  </div>
                )}
                {deliveryMethod === "delivery" && (
                  <div className="flex justify-between">
                    <span>{en ? "Delivery" : "Envío"}</span>
                    <span className="font-mono">
                      {deliveryCfg?.deliveryFeeMode === "free"
                        ? (en ? "Free" : "Gratis")
                        : deliveryCfg?.deliveryFeeMode === "fixed"
                          ? price(deliveryFeeCents, locale, currency)
                          : (en ? "To be arranged" : "A coordinar")}
                    </span>
                  </div>
                )}
              </div>
            )}
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-muted-foreground">Total</span>
              <span className="font-mono text-xl font-bold">{price(finalTotalCents, locale, currency)}</span>
            </div>
            {submitError && <p role="alert" className="text-xs font-medium text-destructive">{submitError}</p>}
            {honeypot}
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCheckout()}
              className={cn(
                "flex h-12 items-center justify-center gap-2 px-5 text-sm font-semibold transition disabled:opacity-60",
                buttonRadiusClass(shop.style?.radius),
                primaryButtonClass(shop.style?.buttonStyle),
              )}
            >
              {submitting ? <Loader2 className="size-4 animate-spin" /> : shop.whatsapp ? <WhatsAppIcon className="size-5" /> : <ShoppingBag className="size-4" />}
              {submitting
                ? (en ? "Creating order…" : "Registrando pedido…")
                : shop.whatsapp
                  ? (en ? "Send order via WhatsApp" : "Enviar pedido por WhatsApp")
                  : (en ? "Confirm order" : "Confirmar pedido")}
            </button>
            <button
              type="button" onClick={() => { cart.clear(); setAppliedCoupon(null); setSubmitError(null); }}
              className="text-center text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              {en ? "Clear bag" : "Vaciar carrito"}
            </button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
