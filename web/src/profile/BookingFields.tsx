import { useState } from "react";
import { Copy, Plus, X } from "lucide-react";
import { type BookingConfig, type Product, type StaffMember, type TimeBlock } from "../catalog";
import { useI18n } from "../i18n";
import { Field, FormSelect } from "../PanelForm";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { type Day, type ProfileDraft, type ProfileErrors, type SetDraft, weekdaysByLocale } from "./draft";
import { DisclosureGroup } from "./controls";

export function HoursEditor({ draft, set, errors, services = [] }: { draft: ProfileDraft; set: SetDraft; errors: ProfileErrors; services?: Product[] }) {
  const { locale, t } = useI18n();
  const en = locale === "en";
  const weekdays = weekdaysByLocale[locale];
  const setDay = (index: number, patch: Partial<Day>) => set({ days: draft.days.map((day, i) => i === index ? { ...day, ...patch } : day) });
  const setBlock = (dayIndex: number, blockIndex: number, patch: Partial<TimeBlock>) => {
    const day = draft.days[dayIndex];
    const blocks = day.blocks.map((b, i) => i === blockIndex ? { ...b, ...patch } : b);
    setDay(dayIndex, { blocks });
  };
  const addBlock = (dayIndex: number) => {
    const day = draft.days[dayIndex];
    if (day.blocks.length >= 4) return;
    const last = day.blocks[day.blocks.length - 1];
    const nextOpen = last?.close && last.close < "17:00" ? "14:00" : "15:00";
    const nextClose = nextOpen < "18:00" ? "18:00" : "20:00";
    setDay(dayIndex, { blocks: [...day.blocks, { open: nextOpen, close: nextClose }] });
  };
  const removeBlock = (dayIndex: number, blockIndex: number) => {
    const day = draft.days[dayIndex];
    if (day.blocks.length <= 1) return;
    setDay(dayIndex, { blocks: day.blocks.filter((_, i) => i !== blockIndex) });
  };
  const firstOpen = draft.days.findIndex((day) => day.open);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl bg-muted/60 p-4">
        <span className="grid gap-0.5">
          <span className="font-medium">{t("profile.acceptBooking")}</span>
          <span className="text-sm text-muted-foreground">{t("profile.acceptBookingDesc")}</span>
        </span>
        <Switch checked={draft.booking} onCheckedChange={(booking) => set({ booking })} />
      </label>
      {draft.booking && (
        <div className="grid min-w-0 grid-cols-1 gap-1">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {en ? "Add split shifts (e.g. lunch breaks) using the + button." : "Podés agregar horarios partidos (ej. pausa de almuerzo) con el botón +."}
            </p>
            {firstOpen >= 0 && (
              <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={() => {
                const source = draft.days[firstOpen];
                set({
                  days: draft.days.map((day) => day.open ? { ...day, blocks: source.blocks.map((b) => ({ ...b })) } : day),
                });
              }}>
                <Copy /> {t("profile.copyDay")} {weekdays[firstOpen].toLowerCase()} {t("profile.toAll")}
              </Button>
            )}
          </div>
          {draft.days.map((day, index) => (
            <div key={index} className={cn("grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 rounded-xl px-3 py-2.5 sm:grid-cols-[140px_minmax(0,1fr)]", day.open ? "bg-muted/35 sm:bg-card" : "bg-transparent")}>
              <label className="flex cursor-pointer items-center gap-3 pt-1">
                <Switch checked={day.open} onCheckedChange={(open) => setDay(index, { open })} aria-label={weekdays[index]} />
                <span className={cn("text-sm font-medium", !day.open && "text-muted-foreground")}>{weekdays[index]}</span>
              </label>
              {day.open ? (
                <div className="col-span-2 grid min-w-0 gap-2 sm:col-span-1">
                  {day.blocks.map((block, bIdx) => (
                    <div key={bIdx} className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                      <Input type="time" step={900} value={block.open} onChange={(e) => setBlock(index, bIdx, { open: e.target.value })} aria-label={weekdays[index]} className="h-9 w-0 min-w-0 flex-1 bg-card px-2 sm:w-32 sm:flex-none sm:px-3 [&::-webkit-date-and-time-value]:text-left [&::-webkit-datetime-edit]:p-0" aria-invalid={errors.days?.[index] ? true : undefined} />
                      <span className="shrink-0 text-xs text-muted-foreground sm:text-sm">{t("profile.to")}</span>
                      <Input type="time" step={900} value={block.close} onChange={(e) => setBlock(index, bIdx, { close: e.target.value })} aria-label={weekdays[index]} className="h-9 w-0 min-w-0 flex-1 bg-card px-2 sm:w-32 sm:flex-none sm:px-3 [&::-webkit-date-and-time-value]:text-left [&::-webkit-datetime-edit]:p-0" aria-invalid={errors.days?.[index] ? true : undefined} />
                      {bIdx === day.blocks.length - 1 && day.blocks.length < 4 && (
                        <Button type="button" variant="ghost" size="icon-xs" className="shrink-0 rounded-full" title={en ? "Add shift" : "Agregar turno"} onClick={() => addBlock(index)}>
                          <Plus className="size-3.5" />
                        </Button>
                      )}
                      {day.blocks.length > 1 && (
                        <Button type="button" variant="ghost" size="icon-xs" className="shrink-0 rounded-full text-muted-foreground hover:text-destructive" title={en ? "Remove shift" : "Quitar turno"} onClick={() => removeBlock(index, bIdx)}>
                          <X className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                  {errors.days?.[index] && <span className="text-xs font-medium text-destructive">{errors.days[index]}</span>}
                </div>
              ) : (
                <span className="pt-1 text-right text-sm text-muted-foreground sm:text-left">{t("profile.closed")}</span>
              )}
            </div>
          ))}
          {errors.hours && <p className="text-sm font-medium text-destructive">{errors.hours}</p>}
          <div className="mt-4 grid gap-2.5 border-t pt-4">
            <BookingConfigEditor config={draft.bookingConfig} onChange={(bookingConfig) => set({ bookingConfig })} />
            <StaffEditor staff={draft.staff} services={services} error={errors.staff} onChange={(staff) => set({ staff })} />
            <BlockedDatesEditor dates={draft.blockedDates} onChange={(blockedDates) => set({ blockedDates })} />
          </div>
        </div>
      )}
    </div>
  );
}

export function BookingConfigEditor({ config, onChange }: { config: BookingConfig; onChange: (next: BookingConfig) => void }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const patch = (p: Partial<BookingConfig>) => onChange({ ...config, ...p });
  const leadHours = (config.leadTimeMinutes ?? 60) >= 60 ? `${Math.round((config.leadTimeMinutes ?? 60) / 60)}h` : `${config.leadTimeMinutes}m`;
  const summary = [
    config.bufferMinutes ? `${config.bufferMinutes}m ${en ? "buffer" : "pausa"}` : null,
    `${leadHours} ${en ? "notice" : "anticipación"}`,
    config.reminderHoursBefore ? `${en ? "Reminder" : "Recordatorio"} ${config.reminderHoursBefore}h` : (en ? "No reminders" : "Sin recordatorios"),
  ].filter(Boolean).join(" · ");
  return (
    <DisclosureGroup
      title={en ? "Agenda rules & automatic reminders" : "Reglas de agenda y recordatorios"}
      summary={summary}
    >
      <p className="text-xs text-muted-foreground">
        {en ? "Customize buffers, advance notice, self-service cancellation window, and email reminders." : "Configurá pausas entre citas, anticipación, cancelación por enlace y recordatorios por correo."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={en ? "Buffer between appointments" : "Descanso entre citas"}>
          <FormSelect
            value={String(config.bufferMinutes ?? 0)}
            onValueChange={(v) => patch({ bufferMinutes: Number(v) })}
            options={[
              { value: "0", label: en ? "None (0 min)" : "Sin descanso (0 min)" },
              { value: "5", label: "5 min" },
              { value: "10", label: "10 min" },
              { value: "15", label: "15 min" },
              { value: "20", label: "20 min" },
              { value: "30", label: "30 min" },
              { value: "45", label: "45 min" },
              { value: "60", label: "60 min" },
            ]}
          />
        </Field>
        <Field label={en ? "Minimum advance notice" : "Anticipación mínima"}>
          <FormSelect
            value={String(config.leadTimeMinutes ?? 60)}
            onValueChange={(v) => patch({ leadTimeMinutes: Number(v) })}
            options={[
              { value: "15", label: "15 min" },
              { value: "30", label: "30 min" },
              { value: "60", label: en ? "1 hour" : "1 hora" },
              { value: "120", label: en ? "2 hours" : "2 horas" },
              { value: "240", label: en ? "4 hours" : "4 horas" },
              { value: "720", label: en ? "12 hours" : "12 horas" },
              { value: "1440", label: en ? "24 hours" : "24 horas" },
              { value: "2880", label: en ? "48 hours" : "48 horas" },
            ]}
          />
        </Field>
        <Field label={en ? "Booking window" : "Horizonte de reserva"}>
          <FormSelect
            value={String(config.horizonDays ?? 60)}
            onValueChange={(v) => patch({ horizonDays: Number(v) })}
            options={[
              { value: "7", label: en ? "7 days" : "7 días" },
              { value: "14", label: en ? "14 days" : "14 días" },
              { value: "30", label: en ? "30 days" : "30 días" },
              { value: "60", label: en ? "60 days" : "60 días" },
              { value: "90", label: en ? "90 days" : "90 días" },
              { value: "180", label: en ? "6 months" : "6 meses" },
              { value: "365", label: en ? "1 year" : "1 año" },
            ]}
          />
        </Field>
        <Field label={en ? "Customer cancel / reschedule cutoff" : "Límite para cancelar o reprogramar"}>
          <FormSelect
            value={String(config.cancelNoticeHours ?? 2)}
            onValueChange={(v) => patch({ cancelNoticeHours: Number(v) })}
            options={[
              { value: "0", label: en ? "Anytime before start" : "Hasta antes de la cita" },
              { value: "2", label: en ? "2 hours before" : "2 horas antes" },
              { value: "4", label: en ? "4 hours before" : "4 horas antes" },
              { value: "12", label: en ? "12 hours before" : "12 horas antes" },
              { value: "24", label: en ? "24 hours before" : "24 horas antes" },
              { value: "48", label: en ? "48 hours before" : "48 horas antes" },
            ]}
          />
        </Field>
        <Field label={en ? "1st email reminder" : "1.er recordatorio por correo"}>
          <FormSelect
            value={String(config.reminderHoursBefore ?? 24)}
            onValueChange={(v) => patch({ reminderHoursBefore: Number(v) })}
            options={[
              { value: "0", label: en ? "Off" : "Desactivado" },
              { value: "6", label: en ? "6 hours before" : "6 horas antes" },
              { value: "12", label: en ? "12 hours before" : "12 horas antes" },
              { value: "24", label: en ? "24 hours before" : "24 horas antes" },
              { value: "48", label: en ? "48 hours before" : "48 horas antes" },
            ]}
          />
        </Field>
        <Field label={en ? "2nd email reminder" : "2.º recordatorio por correo"}>
          <FormSelect
            value={String(config.reminder2HoursBefore ?? 0)}
            onValueChange={(v) => patch({ reminder2HoursBefore: Number(v) })}
            options={[
              { value: "0", label: en ? "Off" : "Desactivado" },
              { value: "1", label: en ? "1 hour before" : "1 hora antes" },
              { value: "2", label: en ? "2 hours before" : "2 horas antes" },
              { value: "4", label: en ? "4 hours before" : "4 horas antes" },
            ]}
          />
        </Field>
      </div>
    </DisclosureGroup>
  );
}

export function slugifyStaff(name: string, existing: StaffMember[]) {
  const base = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "especialista";
  let candidate = base;
  let n = 2;
  while (existing.some((m) => m.id === candidate)) {
    candidate = `${base}-${n++}`;
  }
  return candidate;
}

export function StaffEditor({ staff, services, error, onChange }: { staff: StaffMember[]; services: Product[]; error?: string; onChange: (next: StaffMember[]) => void }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("");
  const maxStaff = 20;

  const add = () => {
    const trimmed = newName.trim();
    if (!trimmed || staff.length >= maxStaff) return;
    onChange([...staff, { id: slugifyStaff(trimmed, staff), name: trimmed, role: newRole.trim(), active: true, serviceSlugs: [] }]);
    setNewName("");
    setNewRole("");
  };
  const update = (id: string, patch: Partial<StaffMember>) => onChange(staff.map((m) => m.id === id ? { ...m, ...patch } : m));
  const toggleService = (id: string, slug: string) => {
    const member = staff.find((m) => m.id === id);
    if (!member) return;
    const current = member.serviceSlugs ?? [];
    const next = current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug];
    update(id, { serviceSlugs: next });
  };

  return (
    <DisclosureGroup
      title={en ? "Specialists / Stations" : "Especialistas / Estaciones"}
      summary={staff.length === 0 ? (en ? "Optional independent agendas" : "Agendas independientes por persona o cabina") : staff.map((m) => m.name).join(", ")}
      badge={staff.length > 0 ? String(staff.length) : undefined}
      forceOpen={Boolean(error)}
    >
      <p className="text-xs text-muted-foreground">
        {en ? "Optional. Add stylists, barbers, or booths so each has an independent agenda." : "Opcional. Agregá personas o cabinas para llevar agendas independientes por especialista."}
      </p>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9.5rem_auto] sm:items-center">
        <Input value={newName} onChange={(e) => setNewName(e.target.value)} disabled={staff.length >= maxStaff} placeholder={en ? "Name (e.g. Ana)" : "Nombre (ej. Ana o Silla 1)"} maxLength={80} className="h-9" />
        <Input value={newRole} onChange={(e) => setNewRole(e.target.value)} disabled={staff.length >= maxStaff} placeholder={en ? "Role (optional)" : "Rol (opcional)"} maxLength={60} className="h-9" />
        <Button type="button" variant="outline" size="sm" className="w-full rounded-full sm:w-auto" disabled={!newName.trim() || staff.length >= maxStaff} onClick={add}>
          <Plus className="size-3.5" /> {en ? "Add" : "Agregar"}
        </Button>
      </div>
      {staff.length > 0 && (
        <div className="grid gap-2">
          {staff.map((m) => (
            <div key={m.id} className="grid gap-2.5 rounded-xl border bg-background/60 p-3">
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[auto_minmax(0,1fr)_9rem_auto]">
                <Switch checked={m.active} onCheckedChange={(active) => update(m.id, { active })} aria-label={m.name} />
                <Input value={m.name} onChange={(e) => update(m.id, { name: e.target.value })} maxLength={80} className="h-8 min-w-0 bg-card text-sm font-medium" />
                <Input value={m.role ?? ""} onChange={(e) => update(m.id, { role: e.target.value })} placeholder={en ? "Role" : "Rol"} maxLength={60} className="col-span-3 h-8 min-w-0 bg-card text-sm sm:col-span-1" />
                <Button type="button" variant="ghost" size="icon-xs" className="col-start-3 row-start-1 rounded-full text-muted-foreground hover:text-destructive sm:col-start-4" onClick={() => onChange(staff.filter((item) => item.id !== m.id))}>
                  <X className="size-3.5" />
                </Button>
              </div>
              {services.length > 0 && (
                <div className="grid gap-1">
                  <span className="text-xs text-muted-foreground">
                    {m.serviceSlugs?.length
                      ? (en ? "Assigned services:" : "Servicios asignados:")
                      : (en ? "Offers all services (click to limit):" : "Atiende todos los servicios (tocá para filtrar):")}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {services.map((svc) => {
                      const selected = m.serviceSlugs?.includes(svc.slug) ?? false;
                      return (
                        <button
                          key={svc.slug}
                          type="button"
                          onClick={() => toggleService(m.id, svc.slug)}
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-xs transition",
                            selected ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {svc.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {error && <p className="text-sm font-medium text-destructive">{error}</p>}
    </DisclosureGroup>
  );
}

export function BlockedDatesEditor({ dates, onChange }: { dates: string[]; onChange: (dates: string[]) => void }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const [nextDate, setNextDate] = useState("");
  const add = () => {
    if (!nextDate || dates.includes(nextDate) || dates.length >= 60) return;
    onChange([...dates, nextDate].sort());
    setNextDate("");
  };
  return (
    <DisclosureGroup
      title={en ? "Blocked dates / Days off" : "Días libres / Fechas bloqueadas"}
      summary={dates.length === 0 ? (en ? "Holidays or unavailable days" : "Feriados o días sin atención") : dates.slice(0, 3).join(", ") + (dates.length > 3 ? ` +${dates.length - 3}` : "")}
      badge={dates.length > 0 ? String(dates.length) : undefined}
    >
      <p className="text-xs text-muted-foreground">{en ? "Holidays or days you won't accept online bookings." : "Feriados o días en los que no recibirás citas en línea."}</p>
      <div className="flex items-center gap-2">
        <DatePicker value={nextDate} onChange={setNextDate} locale={locale} className="h-9 min-w-0 flex-1 sm:w-48 sm:flex-none" />
        <Button type="button" variant="outline" size="sm" className="shrink-0 rounded-full" disabled={!nextDate || dates.length >= 60} onClick={add}>
          <Plus className="size-3.5" /> {en ? "Block date" : "Bloquear"}
        </Button>
      </div>
      {dates.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {dates.map((d) => (
            <span key={d} className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 font-mono text-xs">
              {d}
              <button type="button" onClick={() => onChange(dates.filter((item) => item !== d))} aria-label={d} className="rounded-full p-0.5 text-muted-foreground hover:text-destructive">
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </DisclosureGroup>
  );
}
