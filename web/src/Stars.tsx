import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function Stars({ value, className, label }: { value: number; className?: string; label?: string }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} role="img" aria-label={label ?? `${value} / 5`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = rounded >= n ? 1 : rounded >= n - 0.5 ? 0.5 : 0;
        return (
          <span key={n} className="relative inline-block size-[1em]" aria-hidden="true">
            <Star className="absolute inset-0 size-full opacity-30" strokeWidth={1.75} />
            {fill > 0 && (
              <span className="absolute inset-0 overflow-hidden" style={{ width: fill * 100 + "%" }}>
                <Star className="size-[1em] fill-current" strokeWidth={1.75} />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}
