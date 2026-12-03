import { useId, useState } from "react";
import { Loader2, Star } from "lucide-react";
import { useFormGuard } from "./formGuard";
import { submitReview, type PublicReview } from "./reviews";
import { Stars } from "./Stars";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const labels = {
  es: ["Muy malo", "Malo", "Regular", "Bueno", "Excelente"],
  en: ["Very poor", "Poor", "Okay", "Good", "Excellent"],
};

export function ReviewForm({ kind, token, shopName, review, onSaved, locale }: {
  kind: "booking" | "order";
  token: string;
  shopName: string;
  review: PublicReview | null;
  onSaved: (review: PublicReview) => void;
  locale: "es" | "en";
}) {
  const en = locale === "en";
  const [editing, setEditing] = useState(!review);
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(review?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [thanks, setThanks] = useState(false);
  const { honeypot, guard } = useFormGuard();
  const name = useId();

  if (review && !editing) {
    return (
      <section className="grid gap-2 rounded-2xl border p-4" aria-label={en ? "Your review" : "Tu opinión"}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{en ? "Your review" : "Tu opinión"}</h2>
          <button type="button" onClick={() => { setEditing(true); setThanks(false); }}
            className="text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground">
            {en ? "Edit" : "Editar"}
          </button>
        </div>
        <Stars value={review.rating} className="text-base text-amber-500" label={`${review.rating} / 5`} />
        {review.comment && <p className="text-sm">{review.comment}</p>}
        {thanks && <p role="status" className="text-sm font-medium text-emerald-700 dark:text-emerald-300">{en ? "Thanks for your review!" : "¡Gracias por tu opinión!"}</p>}
      </section>
    );
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (rating < 1) {
      setError(en ? "Choose from 1 to 5 stars." : "Elegí de 1 a 5 estrellas.");
      return;
    }
    setBusy(true);
    setError("");
    const res = await submitReview({ data: { kind, token, rating, comment: comment.trim(), guard: guard() } })
      .catch(() => ({ ok: false as const, error: en ? "Could not send your review." : "No se pudo enviar tu opinión." }));
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setEditing(false);
    setThanks(true);
    onSaved(res.review);
  }

  const shown = hover || rating;
  return (
    <form onSubmit={(e) => void send(e)} className="relative grid gap-3 rounded-2xl border p-4">
      <div className="grid gap-0.5">
        <h2 className="text-sm font-semibold">
          {kind === "booking"
            ? (en ? `How was your visit to ${shopName}?` : `¿Cómo te fue en ${shopName}?`)
            : (en ? `How was your order from ${shopName}?` : `¿Qué te pareció tu pedido de ${shopName}?`)}
        </h2>
        <p className="text-xs text-muted-foreground">
          {en ? "Your first name and initial appear with your review." : "Tu opinión se publica con tu nombre y la inicial del apellido."}
        </p>
      </div>
      <fieldset className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        <legend className="sr-only">{en ? "Rating" : "Calificación"}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer rounded-md p-0.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring" onMouseEnter={() => setHover(n)}>
            <input type="radio" name={name} value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
            <span className="sr-only">{n} — {labels[locale][n - 1]}</span>
            <Star aria-hidden="true" className={cn("size-8 transition-colors", n <= shown ? "fill-amber-400 text-amber-500" : "text-muted-foreground/50")} strokeWidth={1.5} />
          </label>
        ))}
        <span className="ml-2 text-sm text-muted-foreground" aria-hidden="true">{shown ? labels[locale][shown - 1] : ""}</span>
      </fieldset>
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium">{en ? "Comment (optional)" : "Comentario (opcional)"}</span>
        <textarea
          value={comment} onChange={(e) => setComment(e.target.value)} maxLength={600} rows={3}
          className="w-full resize-y rounded-xl border bg-background px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
      </label>
      {honeypot}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy} className="rounded-full">
          {busy && <Loader2 className="size-4 animate-spin" />}
          {review ? (en ? "Update review" : "Actualizar opinión") : (en ? "Send review" : "Enviar opinión")}
        </Button>
        {review && (
          <Button type="button" variant="ghost" className="rounded-full" onClick={() => { setEditing(false); setRating(review.rating); setComment(review.comment); setError(""); }}>
            {en ? "Cancel" : "Cancelar"}
          </Button>
        )}
      </div>
    </form>
  );
}
