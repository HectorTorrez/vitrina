export type GuardKind = "signup" | "login" | "booking" | "order" | "review" | "waitlist";

export interface FormGuard {
  hp?: string;
  ms?: number;
}

export const guardRules: Record<GuardKind, { perHour: number; minMs: number }> = {
  signup: { perHour: 5, minMs: 3000 },
  login: { perHour: 15, minMs: 0 },
  booking: { perHour: 10, minMs: 2500 },
  order: { perHour: 20, minMs: 1500 },
  review: { perHour: 20, minMs: 1500 },
  waitlist: { perHour: 15, minMs: 800 },
};

const HOUR = 60 * 60 * 1000;
const hits = new Map<string, number[]>();

export function clientAddress(request: Request) {
  const forwarded = request.headers.get("X-Forwarded-For");
  const last = forwarded?.split(",").pop()?.trim();
  return last || "local";
}

function prune(now: number) {
  if (hits.size < 5000) return;
  for (const [key, times] of hits) {
    if (times.every((t) => now - t > HOUR)) hits.delete(key);
  }
}

export function overLimit(key: string, perHour: number, now = Date.now()) {
  prune(now);
  const recent = (hits.get(key) ?? []).filter((t) => now - t < HOUR);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > perHour;
}

export type GuardResult = "ok" | "bot" | "limited";

export function checkGuard(request: Request, kind: GuardKind, guard: FormGuard | undefined, now = Date.now()): GuardResult {
  const rule = guardRules[kind];
  if (guard?.hp) return "bot";
  if (rule.minMs > 0 && !(typeof guard?.ms === "number" && guard.ms >= rule.minMs)) return "bot";
  if (overLimit(kind + ":" + clientAddress(request), rule.perHour, now)) return "limited";
  return "ok";
}

export function guardMessage(result: Exclude<GuardResult, "ok">) {
  return result === "limited"
    ? "Hiciste demasiados intentos. Esperá un rato y volvé a intentar."
    : "No pudimos verificar el envío. Recargá la página e intentá de nuevo.";
}

export function resetGuard() {
  hits.clear();
}
