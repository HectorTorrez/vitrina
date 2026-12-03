import { apiFetch } from "./api";
import { isSlug } from "./slug";

export async function proxyShopImage(slug: string, file: "share.png" | "icon.png", request: Request, query = "") {
  if (!isSlug(slug)) return new Response("No encontrado", { status: 404 });
  const headers: Record<string, string> = {};
  const etag = request.headers.get("If-None-Match");
  if (etag) headers["If-None-Match"] = etag;
  const res = await apiFetch("/api/shops/" + slug + "/" + file + query, { headers, timeout: 10000 }).catch(() => null);
  if (!res) return new Response("No disponible", { status: 503 });
  const out = new Headers();
  for (const name of ["Content-Type", "Cache-Control", "ETag"]) {
    const value = res.headers.get(name);
    if (value) out.set(name, value);
  }
  return new Response(res.body, { status: res.status, headers: out });
}
