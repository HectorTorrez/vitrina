import { useCallback, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

export function useHorizontalWheelScroll() {
  const cleanup = useRef<(() => void) | null>(null);
  return useCallback((el: HTMLDivElement | null) => {
    cleanup.current?.();
    cleanup.current = null;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      const atEdge = (e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1);
      if (atEdge) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    cleanup.current = () => el.removeEventListener("wheel", onWheel);
  }, []);
}

export function DisclosureGroup({
  title,
  summary,
  badge,
  defaultOpen = false,
  forceOpen = false,
  children,
}: {
  title: string;
  summary?: string;
  badge?: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = open || forceOpen;
  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setOpen}
      className="rounded-xl border bg-muted/25 transition-colors data-[state=open]:bg-card"
    >
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left transition hover:bg-muted/40 sm:px-4"
        >
          <span className="grid min-w-0 gap-0.5">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <span className="truncate">{title}</span>
              {badge && (
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {badge}
                </span>
              )}
            </span>
            {summary && !isOpen && (
              <span className="truncate text-xs text-muted-foreground">{summary}</span>
            )}
          </span>
          <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", isOpen && "rotate-180")} />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="grid gap-4 border-t px-3.5 pt-4 pb-4 sm:px-4">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function PillGroup<T extends string>({ value, onChange, options, label }: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value || "_default"} type="button" role="radio" aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "h-9 rounded-full border px-3.5 text-xs font-medium transition",
              active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground/40",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
