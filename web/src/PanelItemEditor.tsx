import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { type Product } from "./catalog";
import type { PanelShop } from "./panel";
import { Stepper, usePanelAction } from "./PanelForm";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { type ItemDraft, type ItemErrors, fromDraft, nextPosition, stepHasError, steps, toDraft, validate } from "./item-editor/draft";
import { BasicsStep } from "./item-editor/BasicsStep";
import { PhotoStep } from "./item-editor/PhotoStep";
import { VariantsStep } from "./item-editor/VariantsStep";
import { PublishStep } from "./item-editor/PublishStep";

export { nextPosition } from "./item-editor/draft";

export function ItemEditor({ shop, item, open, onOpenChange }: {
  shop: PanelShop;
  item?: Product;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const products = shop.products;
  const [draft, setDraft] = useState(() => toDraft(item, nextPosition(products)));
  const [initial, setInitial] = useState(draft);
  const [step, setStep] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const { run, pending } = usePanelAction();
  const creating = !item;
  const taken = useMemo(() => new Set(products.map((product) => product.slug)), [products]);
  const errors = validate(draft, taken, creating);
  const visible: ItemErrors = showErrors ? errors : { groups: {} };
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const set = (patch: Partial<ItemDraft>) => setDraft((current) => ({ ...current, ...patch }));

  function reset() {
    const fresh = toDraft(item, nextPosition(products));
    setDraft(fresh);
    setInitial(fresh);
    setStep(0);
    setShowErrors(false);
  }

  function requestClose(next: boolean) {
    if (next) return onOpenChange(true);
    if (dirty && !pending) setConfirmClose(true);
    else {
      onOpenChange(false);
      if (creating) reset();
    }
  }

  function goTo(target: number) {
    if (creating && target > step && steps.slice(step, target).some((_, offset) => stepHasError(errors, step + offset))) {
      setShowErrors(true);
      return;
    }
    setStep(target);
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (creating && step < steps.length - 1) return goTo(step + 1);
    const firstBad = steps.findIndex((_, index) => stepHasError(errors, index));
    if (firstBad >= 0) {
      setShowErrors(true);
      setStep(firstBad);
      return;
    }
    const ok = await run(
      { action: creating ? "crear-item" : "editar-item", shopSlug: shop.slug, item: fromDraft(draft) },
      creating ? "Ficha agregada al catálogo" : "Ficha guardada",
    );
    if (ok) {
      onOpenChange(false);
      if (creating) reset();
      else setInitial(draft);
    }
  }

  const lastStep = step === steps.length - 1;

  return (
    <>
      <Sheet open={open} onOpenChange={requestClose}>
        <SheetContent className="p-0" onOpenAutoFocus={(event) => event.preventDefault()}>
          <form onSubmit={save} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="grid gap-4 border-b px-5 pt-5 pb-4 sm:px-7">
              <div className="grid gap-1 pr-10">
                <SheetTitle>{creating ? "Nueva ficha" : draft.name || "Editar ficha"}</SheetTitle>
                <SheetDescription>
                  {creating ? "Completá los pasos; podés volver atrás en cualquier momento." : "Tocá un paso para ir directo a esa sección."}
                </SheetDescription>
              </div>
              <Stepper
                steps={steps.map((label, index) => ({ label, error: showErrors && stepHasError(errors, index) }))}
                current={step} onSelect={goTo}
                canSelect={(index) => !creating || index <= step || !steps.slice(0, index).some((_, i) => stepHasError(errors, i))}
              />
            </div>

            <fieldset disabled={pending} className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-7">
              {step === 0 && <BasicsStep draft={draft} set={set} errors={visible} creating={creating} shop={shop} taken={taken} />}
              {step === 1 && <PhotoStep draft={draft} set={set} errors={visible} />}
              {step === 2 && <VariantsStep draft={draft} set={set} errors={visible} />}
              {step === 3 && <PublishStep draft={draft} set={set} shop={shop} />}
            </fieldset>

            <div className="flex items-center justify-between gap-3 border-t bg-card px-5 py-4 sm:px-7">
              {creating ? (
                step > 0
                  ? <Button type="button" variant="ghost" className="rounded-full" onClick={() => setStep(step - 1)}><ArrowLeft /> Atrás</Button>
                  : <Button type="button" variant="ghost" className="rounded-full" onClick={() => requestClose(false)}>Cancelar</Button>
              ) : (
                <p className="text-sm text-muted-foreground">{dirty ? "Cambios sin guardar" : "Sin cambios"}</p>
              )}
              <div className="flex gap-2">
                {creating && !lastStep && (
                  <Button type="submit" size="lg" className="rounded-full px-6">Siguiente <ArrowRight /></Button>
                )}
                {(!creating || lastStep) && (
                  <Button type={creating ? "submit" : "button"} size="lg" className="rounded-full px-6" disabled={pending || (!creating && !dirty)} onClick={creating ? undefined : () => void save()}>
                    {pending ? <Loader2 className="animate-spin" /> : <Check />}
                    {pending ? "Guardando…" : creating ? (draft.hidden ? "Guardar como oculta" : "Publicar ficha") : "Guardar cambios"}
                  </Button>
                )}
              </div>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Descartar los cambios?</AlertDialogTitle>
            <AlertDialogDescription>Lo que cambiaste en esta ficha no se va a guardar.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Seguir editando</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => { reset(); onOpenChange(false); }}>
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

