import { useEffect, useRef, useState } from "react";
import type { FormGuard } from "./botGuard";

export function useFormGuard() {
  const shownAt = useRef(0);
  const [hp, setHp] = useState("");
  useEffect(() => {
    shownAt.current = Date.now();
  }, []);
  const guard = (): FormGuard => ({ hp, ms: shownAt.current ? Date.now() - shownAt.current : 0 });
  const honeypot = (
    <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] size-px overflow-hidden opacity-0">
      <label>
        Sitio web (dejalo vacío)
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} />
      </label>
    </div>
  );
  return { honeypot, guard };
}
