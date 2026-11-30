export type ShopTemplateKey = "" | "nails" | "bakery" | "clothing" | "cafe";

export interface ShopTemplateOption {
  key: ShopTemplateKey;
  theme: string;
  swatch: string;
  es: { name: string; desc: string; summary: string };
  en: { name: string; desc: string; summary: string };
}

export const SHOP_TEMPLATES: ShopTemplateOption[] = [
  {
    key: "",
    theme: "costa",
    swatch: "#0f766e",
    es: { name: "En blanco", desc: "Empezá desde cero a tu ritmo.", summary: "Sin fichas de ejemplo" },
    en: { name: "Blank", desc: "Start from scratch at your own pace.", summary: "No sample items" },
  },
  {
    key: "nails",
    theme: "rosa",
    swatch: "#be185d",
    es: { name: "Salón de uñas", desc: "Servicios con duración, variantes y agenda lista.", summary: "4 servicios · Tema Rosa" },
    en: { name: "Nail salon", desc: "Services with duration, variants, and booking hours.", summary: "4 services · Rosa theme" },
  },
  {
    key: "bakery",
    theme: "arena",
    swatch: "#b45309",
    es: { name: "Repostería", desc: "Pasteles, cajas, entregas y pedidos por WhatsApp.", summary: "4 productos · Tema Arena" },
    en: { name: "Bakery", desc: "Cakes, boxes, delivery options, and WhatsApp orders.", summary: "4 products · Arena theme" },
  },
  {
    key: "clothing",
    theme: "lienzo",
    swatch: "#111111",
    es: { name: "Tienda de ropa", desc: "Prendas con tallas, colores y envío fijo.", summary: "4 productos · Tema Lienzo" },
    en: { name: "Clothing store", desc: "Apparel with sizes, colors, and flat-rate shipping.", summary: "4 products · Lienzo theme" },
  },
  {
    key: "cafe",
    theme: "bosque",
    swatch: "#15803d",
    es: { name: "Cafetería", desc: "Bebidas con extras, panadería y retiro en local.", summary: "4 productos · Tema Bosque" },
    en: { name: "Coffee shop", desc: "Drinks with add-ons, pastries, and local pickup.", summary: "4 products · Bosque theme" },
  },
];
