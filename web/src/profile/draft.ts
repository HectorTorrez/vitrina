import { isPossiblePhoneNumber } from "react-phone-number-input";
import { acceptsBookings, type BookingConfig, type DeliveryConfig, type Product, type ShopFAQ, type ShopPolicies, type ShopStyle, type StaffMember, type TimeBlock } from "../catalog";
import type { Profile } from "../panel";

export const weekdaysByLocale = {
  es: ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

export const timezoneOptions = [
  { value: "America/El_Salvador", label: "El Salvador (CST)" },
  { value: "America/Guatemala", label: "Guatemala (CST)" },
  { value: "America/Mexico_City", label: "Ciudad de México (CST)" },
  { value: "America/Costa_Rica", label: "Costa Rica (CST)" },
  { value: "America/Bogota", label: "Bogotá / Lima (COT)" },
  { value: "America/New_York", label: "New York (EST/EDT)" },
  { value: "America/Chicago", label: "Chicago (CST/CDT)" },
  { value: "America/Los_Angeles", label: "Los Angeles (PST/PDT)" },
  { value: "America/Argentina/Buenos_Aires", label: "Buenos Aires (ART)" },
  { value: "America/Santiago", label: "Santiago (CLT)" },
  { value: "Europe/Madrid", label: "Madrid (CET)" },
  { value: "Europe/London", label: "London (GMT/BST)" },
];

export const currencyOptions = [
  { value: "USD", label: "USD ($)" },
  { value: "EUR", label: "EUR (€)" },
  { value: "MXN", label: "MXN ($)" },
  { value: "GTQ", label: "GTQ (Q)" },
  { value: "HNL", label: "HNL (L)" },
  { value: "NIO", label: "NIO (C$)" },
  { value: "CRC", label: "CRC (₡)" },
  { value: "COP", label: "COP ($)" },
  { value: "ARS", label: "ARS ($)" },
  { value: "PEN", label: "PEN (S/)" },
  { value: "CLP", label: "CLP ($)" },
  { value: "GBP", label: "GBP (£)" },
  { value: "CAD", label: "CAD ($)" },
];

export interface Day { open: boolean; blocks: TimeBlock[] }
export interface ProfileDraft {
  name: string;
  description: string;
  theme: string;
  accentColor: string;
  locale: "" | "es" | "en";
  timezone: string;
  currency: string;
  hideBranding: boolean;
  style: ShopStyle;
  delivery: {
    pickupEnabled: boolean;
    pickupNote: string;
    deliveryEnabled: boolean;
    deliveryFeeMode: "free" | "fixed" | "coordinate";
    deliveryFee: string;
    deliveryNote: string;
  };
  paymentMethods: string[];
  policies: Required<ShopPolicies>;
  faqs: ShopFAQ[];
  logoUrl: string;
  backgroundUrl: string;
  instagram: string;
  tiktok: string;
  facebook: string;
  website: string;
  address: string;
  mapUrl: string;
  whatsapp: string;
  booking: boolean;
  days: Day[];
  blockedDates: string[];
  bookingConfig: BookingConfig;
  staff: StaffMember[];
}
export type ProfileErrors = Partial<Record<"name" | "description" | "instagram" | "tiktok" | "whatsapp" | "hours" | "staff" | "faqs", string>> & { days?: Record<number, string> };

export function toDraft(profile?: Profile): ProfileDraft {
  const hours = profile?.hours ?? [];
  return {
    name: profile?.name ?? "",
    description: profile?.description ?? "",
    logoUrl: profile?.logoUrl ?? "",
    backgroundUrl: profile?.backgroundUrl ?? "",
    accentColor: profile?.accentColor ?? "",
    locale: profile?.locale ?? "",
    timezone: profile?.timezone || "America/El_Salvador",
    currency: profile?.currency || "USD",
    hideBranding: Boolean(profile?.hideBranding),
    style: {
      font: profile?.style?.font ?? "",
      bgColor: profile?.style?.bgColor ?? "",
      surfaceColor: profile?.style?.surfaceColor ?? "",
      inkColor: profile?.style?.inkColor ?? "",
      radius: profile?.style?.radius ?? "",
      buttonStyle: profile?.style?.buttonStyle ?? "",
      heroLayout: profile?.style?.heroLayout ?? "",
      catalogLayout: profile?.style?.catalogLayout ?? "",
      cardAspect: profile?.style?.cardAspect ?? "",
      veilOpacity: profile?.style?.veilOpacity ?? 0,
      announcement: profile?.style?.announcement ?? "",
    },
    delivery: {
      pickupEnabled: Boolean(profile?.delivery?.pickupEnabled),
      pickupNote: profile?.delivery?.pickupNote ?? "",
      deliveryEnabled: Boolean(profile?.delivery?.deliveryEnabled),
      deliveryFeeMode: (profile?.delivery?.deliveryFeeMode || "coordinate") as "free" | "fixed" | "coordinate",
      deliveryFee: profile?.delivery?.deliveryFeeCents ? (profile.delivery.deliveryFeeCents / 100).toFixed(2) : "",
      deliveryNote: profile?.delivery?.deliveryNote ?? "",
    },
    paymentMethods: profile?.paymentMethods ?? [],
    policies: {
      shipping: profile?.policies?.shipping ?? "",
      returns: profile?.policies?.returns ?? "",
      cancellation: profile?.policies?.cancellation ?? "",
    },
    faqs: (profile?.faqs ?? []).map((f) => ({ question: f.question, answer: f.answer })),
    theme: profile?.theme || "costa",
    instagram: profile?.instagram ?? "",
    tiktok: profile?.tiktok ?? "",
    facebook: profile?.facebook ?? "",
    website: profile?.website ?? "",
    address: profile?.address ?? "",
    mapUrl: profile?.mapUrl ?? "",
    whatsapp: profile?.whatsapp ? "+" + profile.whatsapp : "",
    booking: acceptsBookings({ hours }),
    days: weekdaysByLocale.es.map((_, index) => {
      const day = hours[index];
      const existingBlocks = day?.blocks?.length
        ? day.blocks.map((b) => ({ open: b.open, close: b.close }))
        : day?.open
          ? [{ open: day.open, close: day.close || "18:00" }]
          : [];
      return {
        open: hours.length ? existingBlocks.length > 0 : index > 0,
        blocks: existingBlocks.length > 0 ? existingBlocks : [{ open: "09:00", close: "18:00" }],
      };
    }),
    blockedDates: profile?.blockedDates ?? [],
    bookingConfig: {
      bufferMinutes: profile?.bookingConfig?.bufferMinutes ?? 0,
      leadTimeMinutes: profile?.bookingConfig?.leadTimeMinutes ?? 60,
      horizonDays: profile?.bookingConfig?.horizonDays ?? 60,
      cancelNoticeHours: profile?.bookingConfig?.cancelNoticeHours ?? 2,
      reminderHoursBefore: profile?.bookingConfig?.reminderHoursBefore ?? 24,
      reminder2HoursBefore: profile?.bookingConfig?.reminder2HoursBefore ?? 0,
    },
    staff: (profile?.staff ?? []).map((m) => ({
      ...m,
      serviceSlugs: m.serviceSlugs ? [...m.serviceSlugs] : [],
    })),
  };
}

export function cleanHandle(value: string) {
  const trimmed = value.trim();
  const fromUrl = trimmed.match(/(?:instagram\.com|tiktok\.com)\/@?([^/?#\s]+)/i);
  return (fromUrl ? fromUrl[1] : trimmed).replace(/^@+/, "");
}

export function fromDraft(draft: ProfileDraft): Profile {
  const deliveryFeeCents = draft.delivery.deliveryFeeMode === "fixed"
    ? Math.max(0, Math.round(Number(draft.delivery.deliveryFee.replace(",", ".") || 0) * 100))
    : 0;
  const delivery: DeliveryConfig = {
    pickupEnabled: draft.delivery.pickupEnabled,
    pickupNote: draft.delivery.pickupNote.trim(),
    deliveryEnabled: draft.delivery.deliveryEnabled,
    deliveryFeeMode: draft.delivery.deliveryEnabled ? draft.delivery.deliveryFeeMode : "",
    deliveryFeeCents,
    deliveryNote: draft.delivery.deliveryNote.trim(),
  };
  return {
    name: draft.name.trim(),
    description: draft.description.trim(),
    theme: draft.theme,
    accentColor: draft.accentColor,
    locale: draft.locale,
    timezone: draft.timezone,
    currency: draft.currency,
    hideBranding: draft.hideBranding,
    style: {
      ...draft.style,
      announcement: (draft.style.announcement ?? "").trim(),
    },
    delivery,
    paymentMethods: draft.paymentMethods,
    policies: {
      shipping: draft.policies.shipping.trim(),
      returns: draft.policies.returns.trim(),
      cancellation: draft.policies.cancellation.trim(),
    },
    faqs: draft.faqs
      .map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }))
      .filter((f) => f.question || f.answer),
    logoUrl: draft.logoUrl,
    backgroundUrl: draft.backgroundUrl,
    instagram: cleanHandle(draft.instagram),
    tiktok: cleanHandle(draft.tiktok),
    facebook: draft.facebook.trim().replace(/^@+/, ""),
    website: draft.website.trim(),
    address: draft.address.trim(),
    mapUrl: draft.mapUrl.trim(),
    whatsapp: draft.whatsapp.replace(/^\+/, ""),
    hours: draft.booking
      ? draft.days.map((day) => {
          if (!day.open || day.blocks.length === 0) return { open: "", close: "" };
          const sorted = [...day.blocks].sort((a, b) => a.open.localeCompare(b.open));
          return sorted.length > 1
            ? { open: sorted[0].open, close: sorted[sorted.length - 1].close, blocks: sorted }
            : { open: sorted[0].open, close: sorted[0].close };
        })
      : [],
    blockedDates: draft.blockedDates,
    bookingConfig: {
      bufferMinutes: draft.bookingConfig.bufferMinutes || 0,
      leadTimeMinutes: draft.bookingConfig.leadTimeMinutes || 60,
      horizonDays: draft.bookingConfig.horizonDays || 60,
      cancelNoticeHours: draft.bookingConfig.cancelNoticeHours || 0,
      reminderHoursBefore: draft.bookingConfig.reminderHoursBefore || 0,
      reminder2HoursBefore: draft.bookingConfig.reminder2HoursBefore || 0,
    },
    staff: draft.staff.map((m) => ({
      id: m.id.trim(),
      name: m.name.trim(),
      role: (m.role ?? "").trim(),
      active: m.active,
      serviceSlugs: m.serviceSlugs?.length ? m.serviceSlugs : undefined,
      hours: m.hours?.length ? m.hours : undefined,
    })),
  };
}

export function validateProfile(draft: ProfileDraft): ProfileErrors {
  const errors: ProfileErrors = {};
  if (!draft.name.trim()) errors.name = "Escribí el nombre de tu tienda.";
  else if (draft.name.trim().length > 100) errors.name = "Usá hasta 100 caracteres.";
  if (draft.description.trim().length > 500) errors.description = "Usá hasta 500 caracteres.";
  for (const key of ["instagram", "tiktok"] as const) {
    const handle = cleanHandle(draft[key]);
    if (handle && !/^[A-Za-z0-9_.]{1,32}$/.test(handle)) errors[key] = "Solo letras, números, puntos y guiones bajos (hasta 32).";
  }
  if (draft.whatsapp && !isPossiblePhoneNumber(draft.whatsapp)) {
    errors.whatsapp = "Revisá el país y completá el número de WhatsApp.";
  }
  if (draft.booking) {
    const days: Record<number, string> = {};
    draft.days.forEach((day, index) => {
      if (!day.open) return;
      if (day.blocks.length === 0) {
        days[index] = "Agregá al menos un bloque horario.";
        return;
      }
      const sorted = [...day.blocks].sort((a, b) => a.open.localeCompare(b.open));
      for (let i = 0; i < sorted.length; i++) {
        const b = sorted[i];
        if (!b.open || !b.close || b.open >= b.close) {
          days[index] = "La apertura debe ser antes del cierre.";
          return;
        }
        if (i > 0 && sorted[i].open < sorted[i - 1].close) {
          days[index] = "Los bloques horarios no pueden superponerse.";
          return;
        }
      }
    });
    if (Object.keys(days).length) errors.days = days;
    if (!draft.days.some((day) => day.open)) errors.hours = "Abrí al menos un día o desactivá las reservas en línea.";
  }
  if (draft.staff.some((m) => !m.name.trim() || !m.id.trim())) {
    errors.staff = "Cada especialista necesita un nombre.";
  }
  if (draft.faqs.some((f) => Boolean(f.question.trim()) !== Boolean(f.answer.trim()))) {
    errors.faqs = "Completá tanto la pregunta como la respuesta, o eliminá la fila vacía.";
  }
  return errors;
}

export const hasErrors = (errors: ProfileErrors) => Object.keys(errors).length > 0;

export type SetDraft = (patch: Partial<ProfileDraft>) => void;

export function previewShop(draft: ProfileDraft, products: Product[]) {
  return { ...fromDraft(draft), products };
}
