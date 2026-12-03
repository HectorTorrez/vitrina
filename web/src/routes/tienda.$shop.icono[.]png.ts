import { createFileRoute } from "@tanstack/react-router";
import { proxyShopImage } from "../shareImage";

export const Route = createFileRoute("/tienda/$shop/icono.png")({
  server: {
    handlers: {
      GET: ({ params, request }) => {
        const size = new URL(request.url).searchParams.get("size");
        return proxyShopImage(params.shop, "icon.png", request, size === "512" || size === "180" ? "?size=" + size : "");
      },
    },
  },
});
