import { createFileRoute } from "@tanstack/react-router";
import { apiFetch } from "../api";
import type { Shop } from "../catalog";
import { isSlug } from "../slug";
import { getTheme } from "../themes";

export const Route = createFileRoute("/tienda/$shop/manifest.webmanifest")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!isSlug(params.shop)) return new Response("No encontrado", { status: 404 });
        const res = await apiFetch("/api/shops/" + params.shop).catch(() => null);
        if (!res) return new Response("No disponible", { status: 503 });
        if (!res.ok) return new Response("No encontrado", { status: 404 });
        const shop: Shop = await res.json();
        const theme = getTheme(shop.theme);
        const base = "/tienda/" + shop.slug;
        const manifest = {
          id: base,
          name: shop.name,
          short_name: Array.from(shop.name).slice(0, 24).join(""),
          description: shop.description || undefined,
          lang: shop.locale || "es",
          start_url: base + "?utm_source=app",
          scope: base,
          display: "standalone",
          background_color: shop.style?.bgColor || theme.colors.bg,
          theme_color: shop.style?.bgColor || theme.colors.bg,
          icons: [
            { src: base + "/icono.png", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: base + "/icono.png?size=512", sizes: "512x512", type: "image/png", purpose: "any" },
          ],
        };
        return new Response(JSON.stringify(manifest), {
          headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
        });
      },
    },
  },
});
