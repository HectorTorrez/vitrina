import { useRef, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, Layers, Plus, Trash2, X } from "lucide-react";
import { price } from "../catalog";
import { AffixInput, Field, FieldError, FormSection } from "../PanelForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type GroupDraft, type OptionDraft, type StepProps, newId, toCents, validMoney } from "./draft";

export const presets: { name: string; values: string[] }[] = [
  { name: "Tamaño", values: ["Pequeño", "Mediano", "Grande"] },
  { name: "Color", values: ["Negro", "Blanco"] },
  { name: "Talla", values: ["S", "M", "L", "XL"] },
];

export function VariantsStep({ draft, set, errors }: StepProps) {
  const base = validMoney(draft.price) ? toCents(draft.price) : 0;
  const focusNext = useRef<string | null>(null);
  const setGroups = (groups: GroupDraft[]) => set({ groups });
  const updateGroup = (id: string, patch: Partial<GroupDraft>) => setGroups(draft.groups.map((group) => group.id === id ? { ...group, ...patch } : group));
  const updateOption = (group: GroupDraft, id: string, patch: Partial<OptionDraft>) =>
    updateGroup(group.id, { values: group.values.map((option) => option.id === id ? { ...option, ...patch } : option) });
  const addOption = (group: GroupDraft) => {
    if (group.values.length >= 12) return;
    const id = newId();
    focusNext.current = id;
    updateGroup(group.id, { values: [...group.values, { id, value: "", surcharge: "" }] });
  };
  const addGroup = (preset?: { name: string; values: string[] }) => {
    if (draft.groups.length >= 8) return;
    const values = (preset?.values ?? [""]).map((value) => ({ id: newId(), value, surcharge: "" }));
    const group = { id: newId(), name: preset?.name ?? "", values };
    focusNext.current = preset ? null : "group-" + group.id;
    setGroups([...draft.groups, group]);
  };
  const move = (index: number, delta: number) => {
    const groups = [...draft.groups];
    const [group] = groups.splice(index, 1);
    groups.splice(index + delta, 0, group);
    setGroups(groups);
  };
  const autoFocus = (key: string) => (element: HTMLInputElement | null) => {
    if (element && focusNext.current === key) {
      element.focus();
      focusNext.current = null;
    }
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <p className="font-medium">Variantes y opciones</p>
        <p className="text-sm text-muted-foreground">
          Por ejemplo Tamaño (Pequeño, Grande) o Color. El cliente elige una opción de cada variante; si una opción cuesta más, poné el recargo.
        </p>
      </div>

      {draft.groups.map((group, index) => {
        const groupErrors = errors.groups[group.id];
        return (
          <FormSection
            key={group.id} title={group.name.trim() || "Variante " + (index + 1)} className="bg-muted/30 p-4 sm:p-5"
            aside={
              <div className="flex shrink-0 gap-0.5">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Subir variante" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp /></Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Bajar variante" disabled={index === draft.groups.length - 1} onClick={() => move(index, 1)}><ArrowDown /></Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Quitar variante" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setGroups(draft.groups.filter((current) => current.id !== group.id))}><Trash2 /></Button>
              </div>
            }
          >
            <Field label="Nombre de la variante" error={groupErrors?.name}>
              <Input
                ref={autoFocus("group-" + group.id)} value={group.name} maxLength={60} placeholder="Tamaño" className="h-10 bg-card" list="variant-names"
                onChange={(e) => updateGroup(group.id, { name: e.target.value })}
              />
            </Field>
            <div className="grid gap-2">
              <div className="grid grid-cols-[minmax(0,1fr)_7.5rem_2rem] gap-2 px-0.5 text-xs font-medium text-muted-foreground sm:grid-cols-[minmax(0,1fr)_8rem_5.5rem_2rem]">
                <span>Opción</span><span>Recargo</span><span className="hidden sm:block">Total</span><span />
              </div>
              {group.values.map((option) => {
                const error = groupErrors?.values[option.id];
                const extra = validMoney(option.surcharge) ? toCents(option.surcharge) : 0;
                return (
                  <div key={option.id} className="grid gap-1">
                    <div className="grid grid-cols-[minmax(0,1fr)_7.5rem_2rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_5.5rem_2rem]">
                      <Input
                        ref={autoFocus(option.id)} value={option.value} maxLength={60} placeholder="Ej. Grande" className="h-10 bg-card"
                        aria-invalid={error ? true : undefined} aria-label="Opción"
                        onChange={(e) => updateOption(group, option.id, { value: e.target.value })}
                        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addOption(group);
                          }
                        }}
                      />
                      <AffixInput
                        prefix="+$" value={option.surcharge} inputMode="decimal" placeholder="0.00" aria-label="Recargo" className="bg-card" inputClassName="font-mono"
                        onChange={(e) => updateOption(group, option.id, { surcharge: e.target.value.replace(/[^\d.,]/g, "") })}
                      />
                      <span className="hidden truncate font-mono text-sm text-muted-foreground sm:block">{price(base + extra)}</span>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Quitar opción" disabled={group.values.length === 1}
                        onClick={() => updateGroup(group.id, { values: group.values.filter((current) => current.id !== option.id) })}>
                        <X />
                      </Button>
                    </div>
                    {error && <FieldError>{error}</FieldError>}
                  </div>
                );
              })}
              <Button type="button" variant="ghost" size="sm" className="justify-self-start rounded-full" disabled={group.values.length >= 12} onClick={() => addOption(group)}>
                <Plus /> Agregar opción {group.values.length >= 12 && "(máximo 12)"}
              </Button>
            </div>
          </FormSection>
        );
      })}
      <datalist id="variant-names">
        {["Tamaño", "Color", "Talla", "Material", "Sabor", "Presentación", "Acabado"].map((name) => <option key={name} value={name} />)}
      </datalist>

      {draft.groups.length === 0 && (
        <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed p-8 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-muted"><Layers className="size-5 text-muted-foreground" /></span>
          <p className="font-medium">Esta ficha no tiene variantes</p>
          <p className="max-w-sm text-sm text-muted-foreground">Es opcional. Si tu {draft.kind === "service" ? "servicio" : "producto"} viene en una sola versión, seguí al siguiente paso.</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className="rounded-full" disabled={draft.groups.length >= 8} onClick={() => addGroup()}>
          <Plus /> Agregar variante
        </Button>
        {draft.groups.length < 8 && presets.filter((preset) => !draft.groups.some((group) => group.name.trim().toLowerCase() === preset.name.toLowerCase())).map((preset) => (
          <Button key={preset.name} type="button" variant="ghost" size="sm" className="rounded-full text-muted-foreground" onClick={() => addGroup(preset)}>
            <Plus /> {preset.name}
          </Button>
        ))}
      </div>
    </div>
  );
}
