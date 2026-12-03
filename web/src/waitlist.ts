import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { apiFetch } from "./api";
import { checkGuard, guardMessage, type FormGuard } from "./botGuard";
import { isSlug } from "./slug";

export const joinWaitlist = createServerFn({ method: "POST" })
  .validator((input: { shop: string; product: string; date?: string; email: string; locale: "es" | "en"; guard?: FormGuard }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (!isSlug(data.shop) || !isSlug(data.product)) return { ok: false, error: "Ficha inválida" };
    if (data.date && !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) return { ok: false, error: "Fecha inválida" };
    const check = checkGuard(getRequest(), "waitlist", data.guard);
    if (check !== "ok") return { ok: false, error: guardMessage(check) };
    const res = await apiFetch("/api/shops/" + data.shop + "/waitlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: data.product, date: data.date ?? "", email: data.email, locale: data.locale }),
      timeout: 7000,
    }).catch(() => null);
    if (!res) return { ok: false, error: "No se pudo guardar tu aviso. Intentá de nuevo." };
    if (!res.ok) return { ok: false, error: (await res.text()).trim() || "No se pudo guardar tu aviso" };
    return { ok: true };
  });
