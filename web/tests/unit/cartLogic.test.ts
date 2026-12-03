import { describe, expect, it } from "vitest";
import type { Product } from "../../src/catalog";
import {
  addToCart, cartTotals, changeQuantity, couponBelowMinimum, couponDiscount, deliveryFee, itemKey, orderTotal, type CartItem,
} from "../../src/store/cartLogic";

function product(overrides: Partial<Product> = {}): Product {
  return {
    kind: "product", durationMinutes: 0, slug: "taza", name: "Taza", priceCents: 1000, available: true,
    artwork: "", position: 1, hidden: false, options: [], ...overrides,
  };
}

const sized = product({
  slug: "lamina", name: "Lámina", priceCents: 1800,
  options: [{ name: "Tamaño", values: ["A4", "A3"], prices: [0, 700] }, { name: "Papel", values: ["Mate", "Satinado"] }],
});

describe("itemKey", () => {
  it("ignores the order of choices", () => {
    expect(itemKey("x", { b: "2", a: "1" })).toBe(itemKey("x", { a: "1", b: "2" }));
  });
});

describe("addToCart", () => {
  it("defaults to the first option value and adds its surcharge", () => {
    let items = addToCart([], sized, { Tamaño: "A3" });
    expect(items).toHaveLength(1);
    expect(items[0].choices).toEqual({ Tamaño: "A3", Papel: "Mate" });
    expect(items[0].unitPriceCents).toBe(2500);
    items = addToCart(items, sized, { Papel: "Mate", Tamaño: "A3" });
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe(2);
    items = addToCart(items, sized, {});
    expect(items).toHaveLength(2);
    expect(cartTotals(items)).toEqual({ count: 3, totalCents: 2500 * 2 + 1800 });
  });

  it("refuses unavailable and sold-out items", () => {
    expect(addToCart([], product({ available: false }), {})).toEqual([]);
    expect(addToCart([], product({ stock: 0 }), {})).toEqual([]);
  });

  it("stops at the stock across all variants of the item", () => {
    const limited = { ...sized, stock: 2 };
    let items = addToCart([], limited, { Tamaño: "A4" });
    items = addToCart(items, limited, { Tamaño: "A3" });
    const full = addToCart(items, limited, { Tamaño: "A3" });
    expect(full).toBe(items);
    expect(cartTotals(full).count).toBe(2);
  });

  it("caps an unlimited item at 99 units", () => {
    let items: CartItem[] = [{ key: itemKey("taza", {}), slug: "taza", name: "Taza", unitPriceCents: 1000, quantity: 99, choices: {} }];
    items = addToCart(items, product(), {});
    expect(items[0].quantity).toBe(99);
  });
});

describe("changeQuantity", () => {
  const products = [product({ stock: 3 })];
  const start = addToCart([], products[0], {});

  it("limits increases to the stock left", () => {
    const items = changeQuantity(start, start[0].key, 10, products);
    expect(items[0].quantity).toBe(3);
  });

  it("removes a line that reaches zero", () => {
    expect(changeQuantity(start, start[0].key, -1, products)).toEqual([]);
  });
});

describe("coupons and totals", () => {
  const percent = { kind: "percent" as const, value: 15, minOrderCents: 0 };
  const fixed = { kind: "fixed" as const, value: 5000, minOrderCents: 2000 };

  it("rounds percentage discounts down", () => {
    expect(couponDiscount(percent, 999)).toBe(149);
  });

  it("never discounts more than the subtotal", () => {
    expect(couponDiscount(fixed, 3000)).toBe(3000);
  });

  it("does not apply below the minimum order", () => {
    expect(couponBelowMinimum(fixed, 1999)).toBe(true);
    expect(couponDiscount(fixed, 1999)).toBe(0);
    expect(couponDiscount(null, 1999)).toBe(0);
  });

  it("charges a fixed delivery fee only for home delivery", () => {
    const config = { deliveryEnabled: true, deliveryFeeMode: "fixed" as const, deliveryFeeCents: 300 };
    expect(deliveryFee("delivery", config)).toBe(300);
    expect(deliveryFee("pickup", config)).toBe(0);
    expect(deliveryFee("delivery", { ...config, deliveryFeeMode: "coordinate" })).toBe(0);
    expect(orderTotal(1000, 1200, 300)).toBe(100);
    expect(orderTotal(1000, 2000, 0)).toBe(0);
  });
});
