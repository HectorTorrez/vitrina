import { type Product } from "../catalog";
import { slugError } from "../slug";

export interface OptionDraft { id: string; value: string; surcharge: string }
export interface GroupDraft { id: string; name: string; values: OptionDraft[] }
export interface ItemDraft {
  kind: Product["kind"];
  name: string;
  description: string;
  category: string;
  badge: "" | "new" | "popular" | "sale";
  slug: string;
  slugEdited: boolean;
  price: string;
  compareAt: string;
  duration: string;
  imageUrl: string;
  gallery: string[];
  groups: GroupDraft[];
  available: boolean;
  trackStock: boolean;
  stock: string;
  hidden: boolean;
  position: number;
}

let counter = 0;
export const newId = () => "n" + ++counter;
export const money = (cents: number) => (cents / 100).toFixed(2);
export const toCents = (value: string) => Math.round(Number(value.replace(",", ".") || 0) * 100);
export const validMoney = (value: string) => /^\d{1,6}([.,]\d{0,2})?$/.test(value.trim());
export const validImage = (url: string) => url.startsWith("/media/") || /^https:\/\/[^/\s]+/.test(url);
export const maxDescription = 2000;
export const maxGallery = 8;

export function toDraft(item: Product | undefined, nextPosition: number): ItemDraft {
  return {
    kind: item?.kind ?? "product",
    name: item?.name ?? "",
    description: item?.description ?? "",
    category: item?.category ?? "",
    badge: item?.badge ?? "",
    slug: item?.slug ?? "",
    slugEdited: Boolean(item),
    price: item ? money(item.priceCents) : "",
    compareAt: item?.compareAtCents ? money(item.compareAtCents) : "",
    duration: item?.durationMinutes ? String(item.durationMinutes) : "60",
    imageUrl: item?.imageUrl ?? "",
    gallery: item?.gallery ?? [],
    groups: (item?.options ?? []).map((group) => ({
      id: newId(),
      name: group.name,
      values: group.values.map((value, index) => ({
        id: newId(), value, surcharge: group.prices?.[index] ? money(group.prices[index]) : "",
      })),
    })),
    available: item?.available ?? true,
    trackStock: item?.stock != null,
    stock: item?.stock != null ? String(item.stock) : "10",
    hidden: item?.hidden ?? false,
    position: item?.position ?? nextPosition,
  };
}

export function nextPosition(products: Product[]) {
  return products.reduce((max, product) => Math.max(max, product.position + 10), 0);
}

export function fromDraft(draft: ItemDraft) {
  return {
    slug: draft.slug,
    name: draft.name.trim(),
    description: draft.description.trim(),
    category: draft.category.trim(),
    badge: draft.badge,
    kind: draft.kind,
    durationMinutes: draft.kind === "service" ? Number(draft.duration) : 0,
    priceCents: toCents(draft.price),
    compareAtCents: draft.compareAt.trim() ? toCents(draft.compareAt) : 0,
    imageUrl: draft.imageUrl.trim(),
    gallery: draft.gallery,
    options: draft.groups.map((group) => ({
      name: group.name.trim(),
      values: group.values.map((option) => option.value.trim()),
      prices: group.values.map((option) => toCents(option.surcharge)),
    })),
    position: draft.position,
    available: draft.available,
    stock: draft.kind === "product" && draft.trackStock ? Math.max(0, Math.min(999999, Math.floor(Number(draft.stock || 0)))) : null,
    hidden: draft.hidden,
  };
}

export interface ItemErrors {
  name?: string;
  description?: string;
  slug?: string;
  price?: string;
  duration?: string;
  imageUrl?: string;
  groups: Record<string, { name?: string; values: Record<string, string> }>;
}

export function validate(draft: ItemDraft, takenSlugs: Set<string>, creating: boolean): ItemErrors {
  const errors: ItemErrors = { groups: {} };
  if (!draft.name.trim()) errors.name = "Escribí un nombre.";
  else if (draft.name.trim().length > 120) errors.name = "Usá hasta 120 caracteres.";
  if (draft.description.trim().length > maxDescription) errors.description = `Usá hasta ${maxDescription} caracteres.`;
  if (creating) {
    errors.slug = slugError(draft.slug) ?? (takenSlugs.has(draft.slug) ? "Otra ficha ya usa este enlace." : undefined);
  }
  if (!draft.price.trim()) errors.price = "Indicá el precio (puede ser 0).";
  else if (!validMoney(draft.price)) errors.price = "Usá un número con hasta 2 decimales, por ejemplo 18.50.";
  if (draft.kind === "service") {
    const minutes = Number(draft.duration);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) errors.duration = "Entre 1 y 1440 minutos.";
  }
  const url = draft.imageUrl.trim();
  if (url && !validImage(url)) errors.imageUrl = "Subí una foto o pegá una dirección que empiece con https://";
  const groupNames = new Set<string>();
  for (const group of draft.groups) {
    const groupErrors: { name?: string; values: Record<string, string> } = { values: {} };
    const name = group.name.trim();
    if (!name) groupErrors.name = "Poné un nombre, por ejemplo Tamaño.";
    else if (groupNames.has(name.toLowerCase())) groupErrors.name = "Ya hay otra variante con este nombre.";
    groupNames.add(name.toLowerCase());
    const values = new Set<string>();
    for (const option of group.values) {
      const value = option.value.trim();
      if (!value) groupErrors.values[option.id] = "Escribí la opción.";
      else if (values.has(value.toLowerCase())) groupErrors.values[option.id] = "Opción repetida.";
      else if (option.surcharge.trim() && !validMoney(option.surcharge)) groupErrors.values[option.id] = "Recargo inválido.";
      values.add(value.toLowerCase());
    }
    if (groupErrors.name || Object.keys(groupErrors.values).length) errors.groups[group.id] = groupErrors;
  }
  return errors;
}

export const stepFields: (keyof ItemErrors)[][] = [["name", "description", "slug", "price", "duration"], ["imageUrl"], ["groups"], []];
export function stepHasError(errors: ItemErrors, step: number) {
  return stepFields[step].some((key) => key === "groups" ? Object.keys(errors.groups).length > 0 : Boolean(errors[key]));
}

export const steps = ["Información", "Fotos", "Variantes", "Publicar"];

export type StepProps = { draft: ItemDraft; set: (patch: Partial<ItemDraft>) => void; errors: ItemErrors };
