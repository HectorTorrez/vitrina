import { createServerFn } from "@tanstack/react-start";
import { apiFetch } from "./api";
import { isSlug } from "./slug";

export type ShopEventType = "shop_view" | "product_view" | "whatsapp_click";

const SOURCE_PATTERN = /^[a-z0-9_-]{1,32}$/;

function sanitizeSource(raw: string | null | undefined): string {
  const s = (raw ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "").slice(0, 32);
  return s && SOURCE_PATTERN.test(s) ? s : "";
}

function detectTrafficSource(shop: string): string {
  if (typeof window === "undefined") return "direct";
  const storageKey = `vitrina:src:${shop}`;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromParam = sanitizeSource(params.get("utm_source") || params.get("src"));
    if (fromParam) {
      window.sessionStorage.setItem(storageKey, fromParam);
      return fromParam;
    }
    const cached = sanitizeSource(window.sessionStorage.getItem(storageKey));
    if (cached) return cached;
    const ref = document.referrer;
    if (ref) {
      try {
        const host = new URL(ref).hostname.toLowerCase();
        if (host !== window.location.hostname.toLowerCase()) {
          let detected = "referral";
          if (host.includes("instagram.")) detected = "instagram";
          else if (host.includes("tiktok.")) detected = "tiktok";
          else if (host.includes("facebook.") || host.includes("fb.")) detected = "facebook";
          else if (host.includes("whatsapp.") || host === "wa.me") detected = "whatsapp";
          else if (host.includes("google.")) detected = "google";
          else if (host.includes("bing.") || host.includes("duckduckgo.")) detected = "search";
          else if (host.includes("t.co") || host.includes("twitter.") || host.includes("x.com")) detected = "x";
          window.sessionStorage.setItem(storageKey, detected);
          return detected;
        }
      } catch {
        // Ignore invalid referrer URLs.
      }
    }
  } catch {
    // Ignore sessionStorage errors in restricted contexts.
  }
  return "direct";
}

export const recordShopEvent = createServerFn({ method: "POST" })
  .validator((input: { shop: string; type: ShopEventType; target?: string; source?: string }) => input)
  .handler(async ({ data }): Promise<void> => {
    if (!isSlug(data.shop)) return;
    if (data.target && !isSlug(data.target)) return;
    await apiFetch("/api/shops/" + data.shop + "/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: data.type,
        target: data.target ?? "",
        source: sanitizeSource(data.source) || "direct",
      }),
      timeout: 3000,
    }).catch(() => undefined);
  });

export function trackEvent(shop: string, type: ShopEventType, target?: string) {
  const source = detectTrafficSource(shop);
  void recordShopEvent({ data: { shop, type, target, source } }).catch(() => undefined);
}
