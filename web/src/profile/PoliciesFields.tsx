import { Plus, X } from "lucide-react";
import { type ShopFAQ } from "../catalog";
import { useI18n } from "../i18n";
import { Field } from "../PanelForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type ProfileDraft, type ProfileErrors, type SetDraft } from "./draft";

export function PoliciesAndFaqsFields({ draft, set, errors }: { draft: ProfileDraft; set: SetDraft; errors: ProfileErrors }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const setPolicy = (patch: Partial<ProfileDraft["policies"]>) =>
    set({ policies: { ...draft.policies, ...patch } });

  const updateFaq = (index: number, patch: Partial<ShopFAQ>) =>
    set({ faqs: draft.faqs.map((item, i) => (i === index ? { ...item, ...patch } : item)) });

  const addFaq = () => {
    if (draft.faqs.length >= 15) return;
    set({ faqs: [...draft.faqs, { question: "", answer: "" }] });
  };

  const removeFaq = (index: number) =>
    set({ faqs: draft.faqs.filter((_, i) => i !== index) });

  return (
    <div className="grid gap-5">
      <Field
        label={en ? "Shipping & delivery times" : "Envíos y tiempos de entrega"}
        optional
        counter={{ value: draft.policies.shipping.length, max: 600 }}
      >
        <Textarea
          value={draft.policies.shipping}
          onChange={(e) => setPolicy({ shipping: e.target.value })}
          maxLength={600}
          rows={2}
          placeholder={en ? "e.g. Orders ship within 24–48 business hours nationwide." : "Ej. Envíos en 24 a 48 horas hábiles a todo el país."}
        />
      </Field>
      <Field
        label={en ? "Returns & exchanges" : "Cambios y devoluciones"}
        optional
        counter={{ value: draft.policies.returns.length, max: 600 }}
      >
        <Textarea
          value={draft.policies.returns}
          onChange={(e) => setPolicy({ returns: e.target.value })}
          maxLength={600}
          rows={2}
          placeholder={en ? "e.g. Exchanges accepted within 7 days with original packaging." : "Ej. Aceptamos cambios dentro de los 7 días con empaque original."}
        />
      </Field>
      <Field
        label={en ? "Booking cancellation policy" : "Política de cancelación de citas"}
        optional
        counter={{ value: draft.policies.cancellation.length, max: 600 }}
      >
        <Textarea
          value={draft.policies.cancellation}
          onChange={(e) => setPolicy({ cancellation: e.target.value })}
          maxLength={600}
          rows={2}
          placeholder={en ? "e.g. Please reschedule or cancel at least 2 hours in advance." : "Ej. Por favor reprogramá o cancelá con al menos 2 horas de anticipación."}
        />
      </Field>

      <div className="grid gap-3 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="grid gap-0.5">
            <span className="text-sm font-medium">{en ? "Frequently asked questions (FAQs)" : "Preguntas frecuentes (FAQs)"}</span>
            <span className="text-xs text-muted-foreground">
              {en ? "Answer common buyer questions right on your storefront." : "Respondé las dudas más comunes directamente en tu tienda."}
            </span>
          </div>
          <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={draft.faqs.length >= 15} onClick={addFaq}>
            <Plus className="size-3.5" /> {en ? "Add question" : "Agregar pregunta"}
          </Button>
        </div>

        {draft.faqs.length > 0 && (
          <div className="grid gap-3">
            {draft.faqs.map((faq, idx) => (
              <div key={idx} className="grid gap-2 rounded-xl border bg-muted/20 p-3">
                <div className="flex items-center gap-2">
                  <Input
                    value={faq.question}
                    maxLength={160}
                    aria-invalid={Boolean(errors.faqs && Boolean(faq.question.trim()) !== Boolean(faq.answer.trim()))}
                    onChange={(e) => updateFaq(idx, { question: e.target.value })}
                    placeholder={en ? "Question (e.g. Do you accept custom orders?)" : "Pregunta (ej. ¿Hacen pedidos personalizados?)"}
                    className="h-9 flex-1 bg-card"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={en ? "Remove question" : "Eliminar pregunta"}
                    onClick={() => removeFaq(idx)}
                    className="shrink-0 rounded-full text-muted-foreground hover:text-destructive"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
                <Textarea
                  value={faq.answer}
                  maxLength={600}
                  rows={2}
                  aria-invalid={Boolean(errors.faqs && Boolean(faq.question.trim()) !== Boolean(faq.answer.trim()))}
                  onChange={(e) => updateFaq(idx, { answer: e.target.value })}
                  placeholder={en ? "Answer" : "Respuesta"}
                  className="bg-card"
                />
              </div>
            ))}
          </div>
        )}
        {errors.faqs && <p className="text-sm font-medium text-destructive">{errors.faqs}</p>}
      </div>
    </div>
  );
}
