import { PanelImageUpload } from "../PanelImageUpload";
import { uploadImage } from "../uploadImage";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import { Field, FieldError } from "../PanelForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mediaVariant } from "../media";
import { type StepProps, maxGallery } from "./draft";

export function PhotoStep({ draft, set, errors }: StepProps) {
  const [showUrl, setShowUrl] = useState(Boolean(draft.imageUrl && !draft.imageUrl.startsWith("/media/")));

  return (
    <div className="grid gap-5">
      <PanelImageUpload label="Foto de la ficha" value={draft.imageUrl} onChange={(imageUrl) => set({ imageUrl })} />
      {showUrl ? (
        <Field label="Dirección de la foto" error={errors.imageUrl} hint="Pegá un enlace HTTPS a una imagen pública.">
          <Input value={draft.imageUrl} onChange={(e) => set({ imageUrl: e.target.value })} placeholder="https://…" maxLength={2048} className="h-10" />
        </Field>
      ) : (
        <button type="button" onClick={() => setShowUrl(true)} className="justify-self-start text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
          Prefiero pegar el enlace de una foto
        </button>
      )}
      {!draft.imageUrl && <p className="text-sm text-muted-foreground">La foto es opcional, pero las fichas con foto se ven mucho mejor en la tienda y al compartirlas.</p>}
      <GalleryEditor draft={draft} set={set} />
    </div>
  );
}

export function GalleryEditor({ draft, set }: Omit<StepProps, "errors">) {
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const gallery = draft.gallery;
  const room = maxGallery - gallery.length - busy;

  async function add(files: File[]) {
    setError(undefined);
    const batch = files.slice(0, Math.max(0, room));
    if (files.length > batch.length) setError(`Podés agregar hasta ${maxGallery} fotos adicionales.`);
    setBusy((count) => count + batch.length);
    for (const file of batch) {
      try {
        const url = await uploadImage(file);
        if (url) set({ gallery: [...draftRef.current.gallery, url] });
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "No se pudo subir la foto");
      } finally {
        setBusy((count) => count - 1);
      }
    }
  }

  const remove = (index: number) => set({ gallery: gallery.filter((_, i) => i !== index) });
  const makeMain = (index: number) => {
    const rest = gallery.filter((_, i) => i !== index);
    set({ imageUrl: gallery[index], gallery: draft.imageUrl ? [draft.imageUrl, ...rest] : rest });
  };
  const move = (index: number, delta: number) => {
    const next = [...gallery];
    const [photo] = next.splice(index, 1);
    next.splice(index + delta, 0, photo);
    set({ gallery: next });
  };

  return (
    <div className="grid gap-3 border-t pt-5">
      <div className="flex items-baseline justify-between gap-3">
        <div className="grid gap-0.5">
          <p className="font-medium">Más fotos <span className="font-normal text-muted-foreground">(opcional)</span></p>
          <p className="text-sm text-muted-foreground">Mostrá otros ángulos, detalles o resultados. Se ven en la página de la ficha.</p>
        </div>
        <span className="shrink-0 font-mono text-xs text-muted-foreground">{gallery.length}/{maxGallery}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {gallery.map((url, index) => (
          <div key={url + index} className="group relative aspect-square overflow-hidden rounded-xl bg-muted ring-1 ring-border">
            <img src={mediaVariant(url, 320)} alt={`Foto adicional ${index + 1}`} referrerPolicy="no-referrer" className="size-full object-cover" />
            <div className="absolute inset-x-1 bottom-1 flex justify-between gap-0.5 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
              <div className="flex gap-0.5">
                <Button type="button" variant="secondary" size="icon-xs" aria-label="Mover antes" disabled={index === 0} onClick={() => move(index, -1)}><ArrowLeft /></Button>
                <Button type="button" variant="secondary" size="icon-xs" aria-label="Mover después" disabled={index === gallery.length - 1} onClick={() => move(index, 1)}><ArrowRight /></Button>
              </div>
              <div className="flex gap-0.5">
                <Button type="button" variant="secondary" size="icon-xs" aria-label="Usar como foto principal" title="Usar como principal" onClick={() => makeMain(index)}><Star /></Button>
                <Button type="button" variant="secondary" size="icon-xs" aria-label="Quitar foto" onClick={() => remove(index)}><Trash2 /></Button>
              </div>
            </div>
          </div>
        ))}
        {Array.from({ length: busy }, (_, index) => (
          <div key={"busy" + index} className="grid aspect-square place-items-center rounded-xl bg-muted ring-1 ring-border">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ))}
        {room > 0 && (
          <button
            type="button" onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); void add(Array.from(e.dataTransfer.files)); }}
            className="grid aspect-square place-items-center rounded-xl border-2 border-dashed bg-muted/40 text-muted-foreground transition hover:border-primary hover:text-foreground"
          >
            <span className="grid justify-items-center gap-1 text-xs font-medium"><ImagePlus className="size-5" /> Agregar</span>
          </button>
        )}
      </div>
      <input
        ref={input} type="file" multiple className="sr-only" tabIndex={-1} aria-label="Agregar fotos adicionales"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          void add(files);
        }}
      />
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}
