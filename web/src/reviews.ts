import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { apiFetch } from "./api";
import { checkGuard, guardMessage, type FormGuard } from "./botGuard";

export interface PublicReview {
  productSlug: string;
  rating: number;
  comment: string;
  author: string;
  date: string;
}

export interface RatingStat {
  count: number;
  average: number;
}

export interface ReviewSummary extends RatingStat {
  items: PublicReview[];
  byProduct: Record<string, RatingStat>;
}

export interface PanelReview extends PublicReview {
  id: number;
  source: "booking" | "order";
  hidden: boolean;
  createdAt: string;
}

const tokenRe = /^[a-f0-9]{16,64}$/;

export const submitReview = createServerFn({ method: "POST" })
  .validator((input: { kind: "booking" | "order"; token: string; rating: number; comment: string; guard?: FormGuard }) => input)
  .handler(async ({ data }): Promise<{ ok: true; review: PublicReview } | { ok: false; error: string }> => {
    if (!tokenRe.test(data.token) || (data.kind !== "booking" && data.kind !== "order")) return { ok: false, error: "Enlace inválido" };
    const check = checkGuard(getRequest(), "review", data.guard);
    if (check !== "ok") return { ok: false, error: guardMessage(check) };
    const path = (data.kind === "booking" ? "/api/bookings/" : "/api/orders/") + data.token + "/review";
    const res = await apiFetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating: data.rating, comment: data.comment }),
      timeout: 7000,
    }).catch(() => null);
    if (!res) return { ok: false, error: "No se pudo enviar tu opinión. Intentá de nuevo." };
    if (!res.ok) return { ok: false, error: (await res.text()).trim() || "No se pudo enviar tu opinión" };
    const detail: { review: PublicReview | null } = await res.json();
    if (!detail.review) return { ok: false, error: "No se pudo enviar tu opinión" };
    return { ok: true, review: detail.review };
  });

export function formatRating(value: number, locale: "es" | "en") {
  return value.toLocaleString(locale === "en" ? "en-US" : "es-SV", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
