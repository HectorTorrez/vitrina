import PhoneInput from "react-phone-number-input";
import { PhoneCountrySelect } from "../PhoneCountrySelect";
import phoneLabelsEs from "react-phone-number-input/locale/es";
import phoneLabelsEn from "react-phone-number-input/locale/en";
import { useI18n } from "../i18n";
import { AffixInput, Field, FormSelect } from "../PanelForm";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type ProfileDraft, type ProfileErrors, type SetDraft, cleanHandle, currencyOptions, timezoneOptions } from "./draft";

export function IdentityFields({ draft, set, errors }: { draft: ProfileDraft; set: SetDraft; errors: ProfileErrors }) {
  const { t } = useI18n();
  return (
    <div className="grid gap-5">
      <Field label={t("profile.shopName")} error={errors.name} counter={{ value: draft.name.length, max: 100 }}>
        <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={100} placeholder="Luna Uñas" className="h-10" />
      </Field>
      <Field
        label={t("profile.description")} optional error={errors.description} counter={{ value: draft.description.length, max: 500 }}
        hint={t("profile.descriptionHint")}
      >
        <Textarea value={draft.description} onChange={(e) => set({ description: e.target.value })} maxLength={500} rows={3} placeholder="Manicura y cuidado de uñas con cita previa en San Salvador." />
      </Field>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label={t("profile.storeLocale")} hint={t("profile.storeLocaleHint")}>
          <FormSelect
            value={draft.locale || "auto"}
            onValueChange={(value) => set({ locale: value === "auto" ? "" : (value as "es" | "en") })}
            options={[
              { value: "auto", label: t("profile.localeAuto") },
              { value: "es", label: t("profile.localeEs") },
              { value: "en", label: t("profile.localeEn") },
            ]}
          />
        </Field>
        <Field label={t("common.language") === "Language" ? "Currency" : "Moneda"}>
          <FormSelect
            value={draft.currency}
            onValueChange={(currency) => set({ currency })}
            options={currencyOptions}
          />
        </Field>
        <Field label={t("common.language") === "Language" ? "Time zone" : "Zona horaria"}>
          <FormSelect
            value={draft.timezone}
            onValueChange={(timezone) => set({ timezone })}
            options={timezoneOptions}
          />
        </Field>
      </div>
    </div>
  );
}

export function ContactFields({ draft, set, errors }: { draft: ProfileDraft; set: SetDraft; errors: ProfileErrors }) {
  const { locale, t } = useI18n();
  return (
    <div className="grid gap-5">
      <Field
        label="WhatsApp" optional error={errors.whatsapp}
        hint={t("profile.whatsappHint")}
      >
        <PhoneInput
          defaultCountry="SV"
          international
          labels={locale === "en" ? phoneLabelsEn : phoneLabelsEs}
          locales={locale}
          countrySelectComponent={PhoneCountrySelect}
          value={draft.whatsapp || undefined}
          onChange={(value) => set({ whatsapp: value ?? "" })}
          className="h-10 gap-2 rounded-lg border border-input bg-background px-3 shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 has-[[aria-invalid=true]]:border-destructive"
          numberInputProps={{ className: "h-full bg-transparent text-base outline-none md:text-sm" }}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Instagram" optional error={errors.instagram}>
          <AffixInput prefix="@" value={draft.instagram} onChange={(e) => set({ instagram: e.target.value })} onBlur={() => set({ instagram: cleanHandle(draft.instagram) })} placeholder="tunegocio" maxLength={80} autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field label="TikTok" optional error={errors.tiktok}>
          <AffixInput prefix="@" value={draft.tiktok} onChange={(e) => set({ tiktok: e.target.value })} onBlur={() => set({ tiktok: cleanHandle(draft.tiktok) })} placeholder="tunegocio" maxLength={80} autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field label="Facebook" optional className="sm:col-span-2">
          <AffixInput prefix="fb.com/" value={draft.facebook} onChange={(e) => set({ facebook: e.target.value })} placeholder="tunegocio" maxLength={64} autoCapitalize="none" spellCheck={false} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={locale === "en" ? "Address / Location" : "Dirección / Ubicación"} optional>
          <Input value={draft.address} onChange={(e) => set({ address: e.target.value })} placeholder={locale === "en" ? "123 Main St, Suite 4" : "Col. Escalón, San Salvador"} maxLength={200} className="h-10" />
        </Field>
        <Field label={locale === "en" ? "Google Maps / Waze link" : "Enlace de Google Maps / Waze"} optional>
          <Input type="url" value={draft.mapUrl} onChange={(e) => set({ mapUrl: e.target.value })} placeholder="https://maps.google.com/..." maxLength={512} className="h-10" />
        </Field>
      </div>
    </div>
  );
}
