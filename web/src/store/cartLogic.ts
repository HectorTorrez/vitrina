import { isProductAvailable, productImage, totalPrice, type DeliveryConfig, type Product } from "../catalog";
import type { CouponValidationResult } from "../orders";

export interface CartItem {
  key: string;
  slug: string;
  name: string;
  imageUrl?: string;
  unitPriceCents: number;
  quantity: number;
  choices: Record<string, string>;
}

export const MAX_QTY = 99;

export function itemKey(slug: string, choices: Record<string, string>) {
  const entries = Object.entries(choices).sort(([a], [b]) => a.localeCompare(b));
  return slug + "::" + entries.map(([k, v]) => `${k}=${v}`).join("|");
}

function stockLimit(product: Pick<Product, "stock"> | undefined) {
  return product?.stock != null ? Math.max(0, product.stock) : MAX_QTY;
}

function qtyForSlug(items: CartItem[], slug: string, exceptKey?: string) {
  return items.filter((i) => i.slug === slug && i.key !== exceptKey).reduce((sum, i) => sum + i.quantity, 0);
}

export function addToCart(items: CartItem[], product: Product, rawChoices: Record<string, string>): CartItem[] {
  if (!isProductAvailable(product)) return items;
  const choices: Record<string, string> = {};
  for (const opt of product.options) {
    choices[opt.name] = rawChoices[opt.name] ?? opt.values[0];
  }
  if (qtyForSlug(items, product.slug) >= stockLimit(product)) return items;
  const key = itemKey(product.slug, choices);
  if (items.some((item) => item.key === key)) {
    return items.map((item) => item.key === key ? { ...item, quantity: Math.min(MAX_QTY, item.quantity + 1) } : item);
  }
  return [...items, {
    key, slug: product.slug, name: product.name, imageUrl: productImage(product),
    unitPriceCents: totalPrice(product, choices), quantity: 1, choices,
  }];
}

export function changeQuantity(items: CartItem[], key: string, delta: number, products: Pick<Product, "slug" | "stock">[]): CartItem[] {
  return items
    .map((item) => {
      if (item.key !== key) return item;
      if (delta > 0) {
        const limit = stockLimit(products.find((p) => p.slug === item.slug));
        const room = Math.max(0, limit - qtyForSlug(items, item.slug, key));
        return { ...item, quantity: Math.min(item.quantity + delta, room) };
      }
      return { ...item, quantity: item.quantity + delta };
    })
    .filter((item) => item.quantity > 0);
}

export function cartTotals(items: CartItem[]) {
  return {
    count: items.reduce((sum, item) => sum + item.quantity, 0),
    totalCents: items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0),
  };
}

type Coupon = Pick<CouponValidationResult, "kind" | "value" | "minOrderCents">;

export function couponBelowMinimum(coupon: Coupon | null, subtotalCents: number) {
  return Boolean(coupon && coupon.minOrderCents > 0 && subtotalCents < coupon.minOrderCents);
}

export function couponDiscount(coupon: Coupon | null, subtotalCents: number) {
  if (!coupon || couponBelowMinimum(coupon, subtotalCents)) return 0;
  const raw = coupon.kind === "percent" ? Math.floor((subtotalCents * coupon.value) / 100) : coupon.value;
  return Math.min(subtotalCents, raw);
}

export function deliveryFee(method: "" | "pickup" | "delivery", config: DeliveryConfig | undefined) {
  return method === "delivery" && config?.deliveryFeeMode === "fixed" ? (config.deliveryFeeCents ?? 0) : 0;
}

export function orderTotal(subtotalCents: number, discountCents: number, feeCents: number) {
  return Math.max(0, subtotalCents - discountCents + feeCents);
}
