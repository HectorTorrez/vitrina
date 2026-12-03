import { createFileRoute } from "@tanstack/react-router";
import { proxyShopImage } from "../shareImage";

export const Route = createFileRoute("/tienda/$shop/compartir.png")({
  server: {
    handlers: {
      GET: ({ params, request }) => proxyShopImage(params.shop, "share.png", request),
    },
  },
});
