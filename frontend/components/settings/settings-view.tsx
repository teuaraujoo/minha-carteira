"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Camera,
  Check,
  Compass,
  FileText,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import { useOnboarding } from "@/components/onboarding/onboarding-provider";
import { DeactivateAccountDialog } from "@/components/settings/deactivate-account-dialog";
import { InstallAppCard } from "@/components/settings/install-app-card";
import { InvitePreferencesCard } from "@/components/settings/invite-preferences-card";
import { NotificationPreferencesCard } from "@/components/settings/notification-preferences-card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCurrentUserQuery } from "@/hooks/use-app-queries";
import { queryKeys } from "@/lib/query-keys";
import { useThemePreference } from "@/lib/theme";
import { ApiClientError, clearCsrfTokenCache } from "@/services/api-client";
import { authService } from "@/services/auth.service";
import { onboardingService } from "@/services/onboarding.service";
import { usersService, type UserProfileDto } from "@/services/users.service";
import { cn } from "@/lib/utils";

const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const E164_BR_PHONE_REGEX = /^\+55\d{2}9\d{8}$/;

function formatBrazilianPhoneMask(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const localDigits = digits.startsWith("55") && digits.length > 11 ? digits.slice(2) : digits;
  const limited = localDigits.slice(0, 11);

  if (limited.length === 0) return "";
  if (limited.length <= 2) return `+55 (${limited}`;
  if (limited.length <= 7) return `+55 (${limited.slice(0, 2)}) ${limited.slice(2)}`;
  return `+55 (${limited.slice(0, 2)}) ${limited.slice(2, 7)}-${limited.slice(7)}`;
}

function normalizeBrazilianPhoneToE164(maskedOrRaw: string): string {
  const digits = maskedOrRaw.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length === 13) {
    return `+${digits}`;
  }
  if (digits.length === 11) {
    return `+55${digits}`;
  }
  return maskedOrRaw.trim();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatMemberSince(isoDate: string | undefined): string {
  if (!isoDate) return "—";
  const timestamp = Date.parse(isoDate);
  if (!Number.isFinite(timestamp)) return "—";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(new Date(timestamp));
}

export function SettingsView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const {
    data: profile = null,
    isLoading: loading,
    error: profileQueryError,
    refetch: refetchProfile,
  } = useCurrentUserQuery();

  const loadError = profileQueryError
    ? profileQueryError instanceof ApiClientError
      ? profileQueryError.message
      : "Não foi possível carregar suas configurações."
    : null;

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const [sendingReset, setSendingReset] = useState(false);
  const [resetSentInfo, setResetSentInfo] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);

  const { preference: activeTheme, setThemePreference } = useThemePreference();

  const nameInput = nameDraft ?? profile?.name ?? "";
  const phoneInput = phoneDraft ?? (profile ? formatBrazilianPhoneMask(profile.phone) : "");

  function applyUpdatedProfile(updated: UserProfileDto) {
    queryClient.setQueryData<UserProfileDto>(queryKeys.me, updated);
    setNameDraft(null);
    setPhoneDraft(null);
    setFailedAvatarUrl(null);
    window.dispatchEvent(
      new CustomEvent<UserProfileDto>("mc:user-profile-updated", { detail: updated }),
    );
  }

  async function handleImageSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      toast.error("Formato inválido. Selecione uma imagem JPEG, PNG ou WebP.");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      toast.error("A imagem deve possuir no máximo 10 MiB.");
      return;
    }

    try {
      setUploadingImage(true);
      const uploaded = await usersService.uploadProfileImage(file);
      const updatedProfile: UserProfileDto | null = profile
        ? { ...profile, profileImage: uploaded }
        : await usersService.getMe();

      if (updatedProfile) {
        applyUpdatedProfile(updatedProfile);
      }
      toast.success("Foto de perfil atualizada com sucesso!");
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível atualizar a foto de perfil.",
      );
    } finally {
      setUploadingImage(false);
    }
  }

  const normalizedName = nameInput.trim();
  const normalizedPhone = normalizeBrazilianPhoneToE164(phoneInput);
  const nameChanged = profile !== null && normalizedName !== profile.name;
  const phoneChanged = profile !== null && normalizedPhone !== profile.phone;
  const hasProfileChanges = nameChanged || phoneChanged;
  const isProfileValid =
    normalizedName.length >= 5 && E164_BR_PHONE_REGEX.test(normalizedPhone);

  async function handleSavePersonalData(event: FormEvent) {
    event.preventDefault();
    if (!profile || savingProfile) return;
    setProfileError(null);

    if (normalizedName.length < 5) {
      setProfileError("O nome completo deve ter pelo menos 5 caracteres.");
      return;
    }
    if (!E164_BR_PHONE_REGEX.test(normalizedPhone)) {
      setProfileError("Informe um celular brasileiro válido com DDD e 9 dígitos.");
      return;
    }
    if (!hasProfileChanges) return;

    const payload: { name?: string; phone?: string } = {};
    if (nameChanged) payload.name = normalizedName;
    if (phoneChanged) payload.phone = normalizedPhone;

    try {
      setSavingProfile(true);
      const updated = await usersService.updateMe(payload);
      applyUpdatedProfile(updated);
      toast.success("Dados pessoais atualizados!");
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível salvar seus dados pessoais.";
      setProfileError(message);
      toast.error(message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSendPasswordReset() {
    if (!profile || sendingReset) return;
    try {
      setSendingReset(true);
      const res = await authService.requestPasswordReset({ email: profile.email });
      const msg =
        res.message ||
        "Enviamos um link de redefinição de senha para o seu e-mail cadastrado.";
      setResetSentInfo(msg);
      toast.success("Instruções enviadas para o seu e-mail!");
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível solicitar redefinição de senha.",
      );
    } finally {
      setSendingReset(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    try {
      setLoggingOut(true);
      await authService.logout();
      clearCsrfTokenCache();
      router.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  }

  if (loading) {
    return (
      <div className="w-full space-y-5">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="h-36 animate-pulse rounded-2xl border bg-card/60" />
            <div className="h-72 animate-pulse rounded-2xl border bg-card/60" />
            <div className="h-32 animate-pulse rounded-2xl border bg-card/60" />
          </div>
          <div className="space-y-5">
            <div className="h-36 animate-pulse rounded-2xl border bg-card/60" />
            <div className="h-72 animate-pulse rounded-2xl border bg-card/60" />
            <div className="h-36 animate-pulse rounded-2xl border bg-card/60" />
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <Card size="sm" className="w-full">
        <CardHeader>
          <CardTitle>Não foi possível carregar suas configurações</CardTitle>
          <CardDescription>{loadError ?? "Erro inesperado ao buscar perfil."}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => void refetchProfile()}>
            <RefreshCw className="mr-1.5 size-4" />
            Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  const avatarUrl = profile.profileImage?.url ?? null;
  const showAvatarImage = avatarUrl !== null && avatarUrl !== failedAvatarUrl;

  return (
    <div className="w-full space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Configurações</h1>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        {/* Coluna esquerda: Perfil, dados pessoais e acesso */}
        <div className="space-y-5">
          {/* 1. Foto de perfil */}
          <Card size="sm">
            <CardHeader>
              <CardTitle>Foto de perfil</CardTitle>
              <CardDescription>
                Envie uma imagem JPEG, PNG ou WebP de até 10 MiB.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-row items-end justify-between gap-4 sm:items-center sm:justify-start">
              <div className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-base font-semibold text-secondary-foreground">
                {showAvatarImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={`Foto de perfil de ${profile.name}`}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedAvatarUrl(avatarUrl)}
                    className="size-full object-cover"
                  />
                ) : profile.name ? (
                  <span>{getInitials(profile.name)}</span>
                ) : (
                  <UserRound className="size-7" aria-hidden="true" />
                )}
              </div>

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => void handleImageSelected(event)}
                  className="sr-only"
                  aria-label="Selecionar foto de perfil"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImage}
                >
                  {uploadingImage ? (
                    <>
                      <Loader2 className="mr-1.5 size-4 animate-spin" />
                      Enviando foto...
                    </>
                  ) : (
                    <>
                      <Camera className="mr-1.5 size-4" />
                      Alterar foto
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* 2. Dados pessoais */}
          <Card size="sm">
            <CardHeader>
              <CardTitle>Dados pessoais</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSavePersonalData} className="space-y-3.5">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="settings-name">Nome completo</Label>
                    <Input
                      id="settings-name"
                      value={nameInput}
                      onChange={(event) => setNameDraft(event.target.value)}
                      minLength={5}
                      maxLength={120}
                      required
                      disabled={savingProfile}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="settings-phone">Telefone celular</Label>
                    <Input
                      id="settings-phone"
                      type="tel"
                      value={phoneInput}
                      onChange={(event) =>
                        setPhoneDraft(formatBrazilianPhoneMask(event.target.value))
                      }
                      placeholder="+55 (11) 99999-9999"
                      required
                      disabled={savingProfile}
                    />
                  </div>
                </div>

                <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Nome de usuário</p>
                    <p className="font-medium">@{profile.username}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">E-mail</p>
                    <p className="truncate font-medium">{profile.email}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Status da conta</p>
                    <Badge variant="secondary" className="mt-1">
                      Ativa
                    </Badge>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Membro desde</p>
                    <p className="font-medium">{formatMemberSince(profile.createdAt)}</p>
                  </div>
                </div>

                {profileError && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {profileError}
                  </p>
                )}

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={!hasProfileChanges || !isProfileValid || savingProfile}
                  >
                    {savingProfile ? (
                      <>
                        <Loader2 className="mr-1.5 size-4 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      "Salvar alterações"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* 3. Segurança e Acesso */}
          <Card size="sm">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>Segurança e Acesso</CardTitle>
              {profile.authProviders?.includes("GOOGLE") && (
                <Badge variant="secondary" className="gap-1.5 font-medium">
                  <Check
                    className="size-3.5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  Conectado com Google
                </Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleSendPasswordReset()}
                  disabled={sendingReset}
                  className="gap-2"
                >
                  {sendingReset ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Enviando link...
                    </>
                  ) : (
                    <>
                      <KeyRound className="size-4" aria-hidden="true" />
                      {profile.hasPassword === false
                        ? "Enviar link para definir senha"
                        : "Enviar link para redefinir senha"}
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="destructive"
                  loading={loggingOut}
                  loadingText="Saindo..."
                  onClick={() => void handleLogout()}
                  className="gap-2"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  Sair da conta
                </Button>
              </div>

              {resetSentInfo && (
                <p role="status" className="text-xs text-emerald-600 dark:text-emerald-400">
                  {resetSentInfo} Confira sua caixa de entrada ({profile.email}).
                </p>
              )}
            </CardContent>
          </Card>

          {/* 4. Guia inicial (Tour e Checklist) */}
          <SettingsOnboardingGuideCard />

          {/* 5. Instalar aplicativo (PWA) */}
          <InstallAppCard />

          {/* 6. Documentos legais */}
          <Card size="sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
                Privacidade e Termos
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              <Link
                href="/terms"
                className={cn(buttonVariants({ variant: "outline" }), "gap-2")}
              >
                <FileText className="size-4" aria-hidden="true" />
                Termos de Uso
              </Link>
              <Link
                href="/privacy"
                className={cn(buttonVariants({ variant: "outline" }), "gap-2")}
              >
                <ShieldCheck className="size-4" aria-hidden="true" />
                Política de Privacidade
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Coluna direita: Aparência, notificações, convites e zona de perigo */}
        <div className="space-y-5">
          {/* 4. Aparência */}
          <Card size="sm">
            <CardHeader>
              <CardTitle>Aparência</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setThemePreference("system")}
                aria-pressed={activeTheme === "system"}
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-xl border p-3 text-left transition-colors",
                  activeTheme === "system"
                    ? "border-[#00C7C4] bg-[#00C7C4]/10"
                    : "hover:bg-muted/50",
                )}
              >
                <div className="flex items-center gap-2.5">
                  <Monitor className="size-4 text-primary" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium">Sistema</p>
                    <p className="text-xs text-muted-foreground">Segue o dispositivo</p>
                  </div>
                </div>
                {activeTheme === "system" && (
                  <Check className="size-4 shrink-0 text-[#015363] dark:text-[#00C7C4]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setThemePreference("light")}
                aria-pressed={activeTheme === "light"}
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-xl border p-3 text-left transition-colors",
                  activeTheme === "light"
                    ? "border-[#00C7C4] bg-[#00C7C4]/10"
                    : "hover:bg-muted/50",
                )}
              >
                <div className="flex items-center gap-2.5">
                  <Sun className="size-4 text-amber-500" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium">Claro</p>
                    <p className="text-xs text-muted-foreground">Superfície clara</p>
                  </div>
                </div>
                {activeTheme === "light" && (
                  <Check className="size-4 shrink-0 text-[#015363] dark:text-[#00C7C4]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setThemePreference("dark")}
                aria-pressed={activeTheme === "dark"}
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-xl border p-3 text-left transition-colors",
                  activeTheme === "dark"
                    ? "border-[#00C7C4] bg-[#00C7C4]/10"
                    : "hover:bg-muted/50",
                )}
              >
                <div className="flex items-center gap-2.5">
                  <Moon className="size-4 text-[#00C7C4]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium">Escuro</p>
                    <p className="text-xs text-muted-foreground">Menor luminosidade</p>
                  </div>
                </div>
                {activeTheme === "dark" && (
                  <Check className="size-4 shrink-0 text-[#015363] dark:text-[#00C7C4]" aria-hidden="true" />
                )}
              </button>
            </CardContent>
          </Card>

          {/* 5. Preferências de notificações */}
          <NotificationPreferencesCard />

          {/* 6. Preferências de convites */}
          <InvitePreferencesCard
            allowFriendRequests={profile.allowFriendRequests}
            allowGroupInvites={profile.allowGroupInvites}
            onProfileUpdated={applyUpdatedProfile}
          />

          {/* 7. Zona de Perigo */}
          <Card size="sm" className="border-destructive/40 bg-destructive/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-destructive">
                <ShieldAlert className="size-5" aria-hidden="true" />
                Zona de Perigo
              </CardTitle>
              <CardDescription>
                Desative sua conta quando precisar pausar seu acesso à plataforma.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                <li>Todas as sessões ativas serão encerradas imediatamente.</li>
                <li>O acesso à plataforma ficará bloqueado enquanto a conta estiver inativa.</li>
                <li>Seus dados financeiros serão preservados para reativação por e-mail.</li>
              </ul>
              <Button
                type="button"
                variant="destructive"
                className="shrink-0"
                onClick={() => setDeactivateOpen(true)}
              >
                Desativar conta
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <DeactivateAccountDialog open={deactivateOpen} onOpenChange={setDeactivateOpen} />
    </div>
  );
}

function SettingsOnboardingGuideCard() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { startTour } = useOnboarding();
  const [busyAction, setBusyAction] = useState<"tour" | "checklist" | null>(null);

  const handleRestartTour = async () => {
    if (busyAction) return;
    setBusyAction("tour");
    try {
      const updated = await onboardingService.updateMyOnboarding({
        resetTour: true,
      });
      queryClient.setQueryData(queryKeys.onboarding, updated);
      router.push("/");
      startTour();
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível reiniciar o tour rápido.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreChecklist = async () => {
    if (busyAction) return;
    setBusyAction("checklist");
    try {
      const updated = await onboardingService.updateMyOnboarding({
        restoreChecklist: true,
      });
      queryClient.setQueryData(queryKeys.onboarding, updated);
      toast.success("Checklist de primeiros passos restaurado na Visão Geral.");
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível restaurar o checklist na Home.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Compass className="size-5 text-primary" aria-hidden="true" />
          Guia inicial
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          variant="outline"
          loading={busyAction === "tour"}
          loadingText="Preparando tour..."
          disabled={Boolean(busyAction)}
          onClick={() => void handleRestartTour()}
          className="cursor-pointer gap-2"
        >
          <Compass className="size-4" aria-hidden="true" />
          Refazer tour rápido
        </Button>

        <Button
          type="button"
          variant="outline"
          loading={busyAction === "checklist"}
          loadingText="Restaurando..."
          disabled={Boolean(busyAction)}
          onClick={() => void handleRestoreChecklist()}
          className="cursor-pointer gap-2"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Reexibir primeiros passos na Home
        </Button>
      </CardContent>
    </Card>
  );
}
