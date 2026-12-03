import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { apiFetch } from "./api";
import type { Shop } from "./catalog";
import type { PanelOrder, ShopCoupon } from "./orders";
import type { PanelReview } from "./reviews";

export type Profile = Omit<Shop, "slug" | "products" | "origin">;
export interface Booking {
  id: number;
  serviceSlug: string;
  staffId?: string;
  staffName?: string;
  customer: string;
  phone: string;
  email?: string;
  notes?: string;
  source: "panel" | "web";
  manageToken?: string;
  startsAt: string;
  endsAt: string;
  cancelled: boolean;
  editable: boolean;
}

export type MemberRole = "owner" | "editor" | "staff";

export interface ShopMember {
  email: string;
  role: MemberRole;
}

export interface DailyStat {
  date: string;
  views: number;
  clicks: number;
  bookings: number;
}

export interface SourceStat {
  source: string;
  views: number;
}

export interface ShopAnalytics {
  views30d: number;
  productViews30d: number;
  whatsappClicks30d: number;
  bookings30d?: number;
  orders30d?: number;
  conversionRate30d?: number;
  prevViews30d?: number;
  prevProductViews30d?: number;
  prevWhatsappClicks30d?: number;
  prevBookings30d?: number;
  prevOrders30d?: number;
  prevConversionRate30d?: number;
  topItems: { slug: string; views: number }[];
  daily?: DailyStat[];
  sources?: SourceStat[];
}

export type PanelShop = Omit<Shop, "origin"> & {
  role: MemberRole;
  members?: ShopMember[];
  bookings: Booking[];
  orders?: PanelOrder[];
  coupons?: ShopCoupon[];
  analytics?: ShopAnalytics;
  reviews?: PanelReview[];
  waitlist?: Record<string, number>;
};
export interface PanelAccess {
  email: string;
  operator: boolean;
  shops: PanelShop[];
}

export const getPanel = createServerFn({ method: "GET" }).handler(async (): Promise<PanelAccess | null> => {
  setResponseHeader("Cache-Control", "private, no-store");
  const response = await apiFetch("/api/panel", { request: getRequest(), timeout: 7000 });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("No se pudo cargar el panel");
  return response.json();
});

export function field(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}
