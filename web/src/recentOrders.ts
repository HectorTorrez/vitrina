export interface RecentOrder {
  code: string;
  token: string;
}

const key = (slug: string) => "vitrina:pedidos:" + slug;
const MAX = 5;

export function recentOrders(slug: string): RecentOrder[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(key(slug)) || "[]");
    return Array.isArray(list)
      ? list.filter((o): o is RecentOrder => typeof o?.code === "string" && /^[a-f0-9]{16,64}$/.test(o?.token)).slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

export function rememberOrder(slug: string, order: RecentOrder) {
  try {
    const list = [order, ...recentOrders(slug).filter((o) => o.token !== order.token)].slice(0, MAX);
    window.localStorage.setItem(key(slug), JSON.stringify(list));
  } catch {
  }
}
