import { useState, type FormEvent } from "react";
import { Loader2, Mail, Shield, Trash2, UserPlus, Users } from "lucide-react";
import { emailError } from "./AuthLayout";
import { useI18n } from "./i18n";
import type { MemberRole, PanelShop } from "./panel";
import { Field, FormSection, FormSelect, SectionHead, usePanelAction } from "./PanelForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const roleDescriptions: Record<MemberRole, { es: { label: string; desc: string }; en: { label: string; desc: string } }> = {
  owner: {
    es: { label: "Propietario", desc: "Acceso total: catálogo, pedidos, agenda, diseño, equipo y plan." },
    en: { label: "Owner", desc: "Full access: catalog, orders, agenda, design, team, and plan." },
  },
  editor: {
    es: { label: "Editor", desc: "Gestiona catálogo, pedidos, cupones y agenda. Sin acceso a diseño, equipo ni plan." },
    en: { label: "Editor", desc: "Manages catalog, orders, coupons, and agenda. Cannot change design, team, or plan." },
  },
  staff: {
    es: { label: "Recepción", desc: "Solo gestiona agenda de citas y estados de pedidos." },
    en: { label: "Reception / Staff", desc: "Manages appointment agenda and order statuses only." },
  },
};

export function PanelTeam({ shop, currentEmail }: { shop: PanelShop; currentEmail: string }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const members = shop.members ?? [];
  const ownerCount = members.filter((m) => m.role === "owner").length;
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("staff");
  const [showError, setShowError] = useState(false);
  const { run, pending } = usePanelAction();

  const mailErr = emailError(email);

  async function invite(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (mailErr) {
      setShowError(true);
      return;
    }
    const ok = await run(
      { action: "invitar-miembro", shopSlug: shop.slug, memberEmail: email.trim(), memberRole: role },
      en ? "Collaborator invited" : "Colaborador invitado",
    );
    if (ok) {
      setEmail("");
      setShowError(false);
    }
  }

  const roleOptions: { value: MemberRole; label: string }[] = [
    { value: "owner", label: roleDescriptions.owner[en ? "en" : "es"].label },
    { value: "editor", label: roleDescriptions.editor[en ? "en" : "es"].label },
    { value: "staff", label: roleDescriptions.staff[en ? "en" : "es"].label },
  ];

  return (
    <div className="grid gap-6">
      <SectionHead
        label={en ? "Team" : "Equipo"}
        title={en ? "Collaborators & roles" : "Colaboradores y roles"}
        text={en
          ? "Invite team members by email and control which areas of the panel they can manage."
          : "Invitá colaboradores por correo y definí qué secciones del panel pueden administrar."}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {(["owner", "editor", "staff"] as const).map((r) => (
          <div key={r} className="grid gap-1 rounded-2xl border bg-card p-4">
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <Shield className="size-4 text-brand-ink" />
              {roleDescriptions[r][en ? "en" : "es"].label}
            </span>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {roleDescriptions[r][en ? "en" : "es"].desc}
            </p>
          </div>
        ))}
      </div>

      <FormSection
        title={en ? "Invite collaborator" : "Invitar colaborador"}
        text={en
          ? "Once added, they can sign in at /ingresar using their email address."
          : "Al agregarlo, podrá iniciar sesión en /ingresar usando su correo electrónico."}
      >
        <form onSubmit={invite} noValidate className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end">
          <Field label={en ? "Email address" : "Correo electrónico"} error={showError ? mailErr : null}>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colaborador@correo.com"
              maxLength={254}
              autoCapitalize="none"
              spellCheck={false}
              className="h-10"
            />
          </Field>
          <Field label={en ? "Role" : "Rol"}>
            <FormSelect value={role} onValueChange={(v) => setRole(v as MemberRole)} options={roleOptions} />
          </Field>
          <Button type="submit" disabled={pending} className="h-10 rounded-full px-5">
            {pending ? <Loader2 className="animate-spin" /> : <UserPlus className="size-4" />}
            {en ? "Invite" : "Invitar"}
          </Button>
        </form>
      </FormSection>

      <FormSection title={en ? `Members (${members.length})` : `Miembros (${members.length})`}>
        {members.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Users className="size-4" />
            {en ? "No members found." : "No hay miembros registrados."}
          </p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {members.map((member) => {
              const isSelf = member.email.toLowerCase() === currentEmail.toLowerCase();
              const isLastOwner = member.role === "owner" && ownerCount <= 1;
              return (
                <li key={member.email} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold uppercase">
                      {member.email[0]}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{member.email}</span>
                        {isSelf && <Badge variant="secondary" className="text-[11px]">{en ? "You" : "Vos"}</Badge>}
                      </div>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Mail className="size-3" />
                        {roleDescriptions[member.role][en ? "en" : "es"].desc}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-40">
                      <FormSelect
                        value={member.role}
                        disabled={pending || isLastOwner}
                        onValueChange={(nextRole) =>
                          void run(
                            { action: "cambiar-rol-miembro", shopSlug: shop.slug, memberEmail: member.email, memberRole: nextRole },
                            en ? "Role updated" : "Rol actualizado",
                          )
                        }
                        options={roleOptions}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={pending || isLastOwner}
                      title={isLastOwner
                        ? (en ? "At least one owner is required" : "Se requiere al menos un propietario")
                        : (en ? "Remove member" : "Quitar miembro")}
                      aria-label={en ? "Remove member" : "Quitar miembro"}
                      className="rounded-full text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        void run(
                          { action: "eliminar-miembro", shopSlug: shop.slug, memberEmail: member.email },
                          en ? "Member removed" : "Miembro eliminado",
                        )
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </FormSection>
    </div>
  );
}
