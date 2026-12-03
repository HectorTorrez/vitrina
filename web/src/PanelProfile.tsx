import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Eye, FileText, Loader2, MessageCircle, Palette, Sparkles, Store, Truck, X, type LucideIcon } from "lucide-react";
import "react-phone-number-input/style.css";
import { type Product } from "./catalog";
import { useI18n } from "./i18n";
import type { PanelShop } from "./panel";
import { AffixInput, Field, FormSection, SaveBar, Stepper, usePanelAction } from "./PanelForm";
import { useShopSlugField, type ShopSlugStatus } from "./shopSlug";
import { SHOP_TEMPLATES, type ShopTemplateKey } from "./templates";
import { StorefrontPreview } from "./store/StorefrontPreview";
import { emailError } from "./AuthLayout";
import { getTheme } from "./themes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { type ProfileDraft, type SetDraft, fromDraft, hasErrors, previewShop, toDraft, validateProfile } from "./profile/draft";
import { ContactFields, IdentityFields } from "./profile/IdentityFields";
import { AppearanceFields } from "./profile/AppearanceFields";
import { useHorizontalWheelScroll } from "./profile/controls";
import { CommerceFields } from "./profile/CommerceFields";
import { HoursEditor } from "./profile/BookingFields";
import { PoliciesAndFaqsFields } from "./profile/PoliciesFields";

type ProfileTab = "identidad" | "apariencia" | "contacto" | "comercio" | "politicas" | "reservas";

function MobilePreviewSheet({
  open,
  onOpenChange,
  draft,
  products,
  slug,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: ProfileDraft;
  products: Product[];
  slug: string;
}) {
  const { locale, t } = useI18n();
  const en = locale === "en";
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90svh] gap-0 p-0 lg:hidden">
        <div className="flex flex-col items-center border-b px-5 pt-3 pb-3.5">
          <span className="mb-2.5 h-1 w-10 rounded-full bg-muted-foreground/30" aria-hidden="true" />
          <div className="w-full pr-8">
            <SheetTitle className="text-lg">{t("profile.preview")}</SheetTitle>
            <SheetDescription className="truncate font-mono text-xs">
              /tienda/{slug || (en ? "your-shop" : "tu-tienda")}
            </SheetDescription>
          </div>
        </div>
        <div className="overflow-y-auto px-4 pt-4 pb-6">
          <StorefrontPreview shop={previewShop(draft, products)} slug={slug} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function ProfileEditor({ shop }: { shop: PanelShop }) {
  const { locale, t } = useI18n();
  const en = locale === "en";
  const initial = useMemo(() => toDraft(shop), [shop]);
  const [draft, setDraft] = useState(initial);
  const [activeTab, setActiveTab] = useState<ProfileTab>("identidad");
  const tabsScrollRef = useHorizontalWheelScroll();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { run, pending } = usePanelAction();
  const errors = validateProfile(draft);
  const visibleErrors = showErrors ? errors : {};
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const set: SetDraft = (patch) => setDraft((current) => ({ ...current, ...patch }));

  const tabHasError: Record<ProfileTab, boolean> = {
    identidad: Boolean(errors.name || errors.description),
    apariencia: false,
    contacto: Boolean(errors.whatsapp || errors.instagram || errors.tiktok),
    comercio: false,
    politicas: Boolean(errors.faqs),
    reservas: Boolean(errors.hours || errors.days || errors.staff),
  };

  const tabs: { id: ProfileTab; label: string; icon: LucideIcon }[] = [
    { id: "identidad", label: t("profile.identity"), icon: Store },
    { id: "apariencia", label: t("profile.appearance"), icon: Palette },
    { id: "contacto", label: en ? "Contact" : "Contacto", icon: MessageCircle },
    { id: "comercio", label: en ? "Delivery & pay" : "Entregas y pagos", icon: Truck },
    { id: "politicas", label: en ? "Policies & FAQs" : "Políticas y FAQs", icon: FileText },
    { id: "reservas", label: en ? "Bookings" : "Reservas", icon: CalendarDays },
  ];

  const accentDot = draft.accentColor || getTheme(draft.theme).colors.accent;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (uploading || pending) return;
    if (hasErrors(errors)) {
      setShowErrors(true);
      const firstErrorTab = tabs.find((tab) => tabHasError[tab.id])?.id;
      if (firstErrorTab && firstErrorTab !== activeTab) {
        setActiveTab(firstErrorTab);
      }
      requestAnimationFrame(() =>
        requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus()),
      );
      return;
    }
    const profile = fromDraft(draft);
    if (await run({ action: "editar-tienda", shopSlug: shop.slug, profile }, t("profile.updated"))) {
      setShowErrors(false);
      setDraft(toDraft(profile));
    }
  }

  return (
    <form onSubmit={save} noValidate className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6">
      <fieldset disabled={pending || uploading} className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5">
        <div className="sticky top-14 z-30 -mx-4 flex min-w-0 items-center gap-2 border-b bg-background/95 px-4 py-2.5 backdrop-blur-md lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
          <div
            role="tablist"
            aria-label={t("profile.sectionTitle")}
            ref={tabsScrollRef}
            className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overscroll-x-contain lg:flex-wrap"
          >
            {tabs.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              const invalid = showErrors && tabHasError[id];
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={(e) => {
                    setActiveTab(id);
                    e.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
                  }}
                  className={cn(
                    "relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition sm:text-sm",
                    active
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span>{label}</span>
                  {invalid && (
                    <span
                      className={cn("size-2 rounded-full", active ? "bg-brand" : "bg-destructive")}
                      aria-label={en ? "Has errors" : "Tiene errores"}
                    />
                  )}
                </button>
              );
            })}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={t("profile.preview")}
            onClick={() => setPreviewOpen(true)}
            className="h-9 shrink-0 rounded-full bg-card px-3 text-xs font-semibold shadow-xs lg:hidden"
          >
            <span className="size-2.5 rounded-full ring-1 ring-black/15" style={{ background: accentDot }} aria-hidden="true" />
            <Eye className="size-3.5" />
            <span className="sr-only sm:not-sr-only">{t("profile.preview")}</span>
          </Button>
        </div>

        <div role="tabpanel" className="min-w-0">
          {activeTab === "identidad" && (
            <FormSection title={t("profile.identity")} text={t("profile.identityDesc")}>
              <IdentityFields draft={draft} set={set} errors={visibleErrors} />
            </FormSection>
          )}
          {activeTab === "apariencia" && (
            <FormSection title={t("profile.appearance")} text={en ? "Customize your storefront theme, colors, images, and layout." : "Personalizá tema, colores, imágenes y diseño de tu tienda."}>
              <AppearanceFields draft={draft} set={set} setUploading={setUploading} />
            </FormSection>
          )}
          {activeTab === "contacto" && (
            <FormSection title={t("profile.contact")} text={t("profile.contactDesc")}>
              <ContactFields draft={draft} set={set} errors={visibleErrors} />
            </FormSection>
          )}
          {activeTab === "comercio" && (
            <FormSection
              title={en ? "Delivery & payment methods" : "Entregas y métodos de pago"}
              text={en ? "Define how you deliver orders and which payment methods you accept." : "Definí cómo entregás tus pedidos y qué formas de pago aceptás."}
            >
              <CommerceFields draft={draft} set={set} />
            </FormSection>
          )}
          {activeTab === "politicas" && (
            <FormSection
              title={en ? "Policies & FAQs" : "Políticas y preguntas frecuentes"}
              text={en ? "Shown at the bottom of your catalog to build trust before buying or booking." : "Se muestran al final de tu catálogo para dar confianza antes de comprar o reservar."}
            >
              <PoliciesAndFaqsFields draft={draft} set={set} errors={visibleErrors} />
            </FormSection>
          )}
          {activeTab === "reservas" && (
            <FormSection
              title={t("profile.onlineBooking")}
              text={en ? "Set your business hours, booking rules, specialists, and days off." : "Configurá horarios de atención, reglas de agenda, especialistas y días libres."}
            >
              <HoursEditor draft={draft} set={set} errors={visibleErrors} services={shop.products.filter((p) => p.kind === "service")} />
            </FormSection>
          )}
        </div>

        <SaveBar dirty={dirty || pending} pending={pending} onDiscard={() => { setDraft(initial); setShowErrors(false); }} />
      </fieldset>
      <aside className="hidden lg:sticky lg:top-8 lg:block">
        <StorefrontPreview shop={previewShop(draft, shop.products)} slug={shop.slug} />
      </aside>
      <MobilePreviewSheet open={previewOpen} onOpenChange={setPreviewOpen} draft={draft} products={shop.products} slug={shop.slug} />
    </form>
  );
}

const wizardSteps = ["Tu tienda", "Apariencia", "Contacto"];

export function CreateShopWizard({ operator }: { operator: boolean }) {
  const { locale, t } = useI18n();
  const en = locale === "en";
  const [step, setStep] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [template, setTemplate] = useState<ShopTemplateKey>("");
  const [draft, setDraft] = useState(() => ({ ...toDraft(), booking: false }));
  const link = useShopSlugField();
  const [email, setEmail] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { run, pending } = usePanelAction();
  const set: SetDraft = (patch) => setDraft((current) => ({ ...current, ...patch }));
  const errors = validateProfile(draft);
  const mailError = operator ? emailError(email) : null;
  const stepValid = [
    !errors.name && !errors.description && !link.error && !mailError,
    true,
    !errors.whatsapp && !errors.instagram && !errors.tiktok && !errors.hours && !errors.days,
  ];
  const visible = showErrors ? errors : {};
  const accentDot = draft.accentColor || getTheme(draft.theme).colors.accent;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (uploading || pending) return;
    if (!stepValid[step]) {
      setShowErrors(true);
      return;
    }
    setShowErrors(false);
    if (step < wizardSteps.length - 1) {
      setStep(step + 1);
      return;
    }
    const ok = await run({
      action: "crear-tienda", shopSlug: link.slug, template, profile: fromDraft(draft), ...(operator ? { email: email.trim() } : {}),
    }, operator ? "Tienda creada y vendedor habilitado" : "¡Tu tienda está lista!");
    if (ok && operator) {
      setTemplate("");
      setDraft({ ...toDraft(), booking: false });
      link.reset();
      setEmail("");
      setStep(0);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <fieldset disabled={pending || uploading} className="grid min-w-0 grid-cols-1 gap-5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <Stepper
              steps={wizardSteps.map((label) => ({ label }))} current={step}
              onSelect={setStep} canSelect={(index) => index < step || stepValid.slice(0, index).every(Boolean)}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPreviewOpen(true)}
            className="h-9 shrink-0 rounded-full bg-card px-3 text-xs font-semibold shadow-xs lg:hidden"
          >
            <span className="size-2.5 rounded-full ring-1 ring-black/15" style={{ background: accentDot }} aria-hidden="true" />
            <Eye className="size-3.5" />
            <span className="sr-only sm:not-sr-only">{t("profile.preview")}</span>
          </Button>
        </div>
        {step === 0 && (
          <FormSection title="Datos de la tienda" text="Podés cambiar el nombre y la descripción cuando quieras. El enlace es definitivo.">
            <Field label={en ? "Industry template" : "Plantilla por rubro"} optional hint={en ? "Preloads sample products/services and matching theme." : "Carga fichas de ejemplo y un tema acorde a tu negocio."}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {SHOP_TEMPLATES.map((tpl) => {
                  const copy = en ? tpl.en : tpl.es;
                  const active = template === tpl.key;
                  return (
                    <button
                      key={tpl.key || "blank"}
                      type="button"
                      onClick={() => {
                        setTemplate(tpl.key);
                        set({ theme: tpl.theme });
                      }}
                      className={cn(
                        "grid gap-0.5 rounded-xl border p-3 text-left transition",
                        active ? "border-primary bg-accent/50 ring-2 ring-primary/15" : "bg-card hover:border-foreground/30",
                      )}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: tpl.swatch }} />
                        <span className="truncate">{copy.name}</span>
                      </span>
                      <span className="text-[11px] text-muted-foreground">{copy.summary}</span>
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label="Nombre de la tienda" error={visible.name} counter={{ value: draft.name.length, max: 100 }}>
              <Input
                value={draft.name} maxLength={100} placeholder="Luna Uñas" className="h-10" autoFocus
                onChange={(e) => {
                  set({ name: e.target.value });
                  link.followName(e.target.value);
                }}
              />
            </Field>
            <Field
              label="Enlace público" error={(showErrors || link.status === "taken") && link.error}
              hint={<SlugStatus status={link.status} />}
            >
              <AffixInput
                prefix="/tienda/" value={link.slug} maxLength={64} placeholder="luna-unas" autoCapitalize="none" spellCheck={false}
                inputClassName="font-mono"
                onChange={(e) => link.type(e.target.value)}
                onBlur={link.trim}
                suffix={link.canSuggest(draft.name) ? (
                  <Button type="button" variant="secondary" size="xs" className="rounded-full" onClick={() => link.suggest(draft.name)}>
                    <Sparkles /> Sugerir
                  </Button>
                ) : undefined}
              />
            </Field>
            <Field label="Descripción" optional error={visible.description} counter={{ value: draft.description.length, max: 500 }}>
              <Textarea value={draft.description} onChange={(e) => set({ description: e.target.value })} maxLength={500} rows={3} placeholder="Qué ofrecés y dónde." />
            </Field>
            {operator && (
              <Field label="Correo del vendedor" error={showErrors && mailError} hint="Le habilitamos el acceso al panel con este correo.">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} placeholder="vendedor@correo.com" className="h-10" autoCapitalize="none" spellCheck={false} />
              </Field>
            )}
          </FormSection>
        )}
        {step === 1 && (
          <FormSection title="Apariencia">
            <AppearanceFields draft={draft} set={set} setUploading={setUploading} />
          </FormSection>
        )}
        {step === 2 && (
          <>
            <FormSection title="Contacto y redes" text="Todo es opcional; lo podés completar después.">
              <ContactFields draft={draft} set={set} errors={visible} />
            </FormSection>
            <FormSection title="Reservas en línea">
              <HoursEditor draft={draft} set={set} errors={visible} />
            </FormSection>
          </>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {step > 0
            ? <Button type="button" variant="ghost" className="rounded-full" onClick={() => setStep(step - 1)}><ArrowLeft /> Atrás</Button>
            : <span />}
          <Button type="submit" size="lg" className="rounded-full px-6">
            {pending && <Loader2 className="animate-spin" />}
            {step < wizardSteps.length - 1
              ? <>Continuar <ArrowRight /></>
              : pending ? "Creando…" : operator ? "Crear tienda y habilitar vendedor" : "Crear mi tienda"}
          </Button>
        </div>
      </fieldset>
      <aside className="hidden lg:sticky lg:top-8 lg:block">
        <StorefrontPreview shop={previewShop(draft, [])} slug={link.slug} />
      </aside>
      <MobilePreviewSheet open={previewOpen} onOpenChange={setPreviewOpen} draft={draft} products={[]} slug={link.slug} />
    </form>
  );
}

function SlugStatus({ status }: { status: ShopSlugStatus }) {
  if (status === "checking") return <span className="inline-flex items-center gap-1.5"><Loader2 className="size-3 animate-spin" /> Comprobando…</span>;
  if (status === "free") return <span className="inline-flex items-center gap-1.5 font-medium text-success"><Check className="size-3" /> Disponible</span>;
  if (status === "taken") return <span className="inline-flex items-center gap-1.5 text-destructive"><X className="size-3" /> Ocupado</span>;
  return <>Solo minúsculas, números y guiones. Se arma solo a partir del nombre.</>;
}
