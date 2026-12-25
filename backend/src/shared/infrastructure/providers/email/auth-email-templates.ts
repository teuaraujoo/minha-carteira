import { readFile } from "node:fs/promises";

export interface EmailInlineAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
  contentId: string;
}

export interface RenderedEmailTemplate {
  html: string;
  text: string;
  attachments?: EmailInlineAttachment[];
}

type AuthEmailTemplateName =
  | "password-reset.html"
  | "password-changed.html"
  | "account-reactivation.html"
  | "account-deleted.html"
  | "mfa-code.html"
  | "friend-request.html"
  | "access-invite.html";

type LayoutTemplateName = "layout.html" | AuthEmailTemplateName;

const EMAIL_LOGO_CONTENT_ID = "minha-carteira-logo";
const EMAIL_LOGO_FILENAME = "logo.png";
const EMAIL_LOGO_CONTENT_TYPE = "image/png";

export class AuthEmailTemplates {
  private readonly templateCache = new Map<LayoutTemplateName, Promise<string>>();
  private logoCache?: Promise<Buffer>;

  async passwordReset(resetUrl: string): Promise<RenderedEmailTemplate> {
    const safeUrl = validateLink(resetUrl);
    return this.buildEmail({
      templateName: "password-reset.html",
      title: "Redefinição de senha — Minha Carteira",
      preheader: "Use o link para criar uma nova senha para sua conta.",
      variables: { RESET_URL: safeUrl },
      text: `Para redefinir sua senha, acesse: ${safeUrl}\n\nSe você não solicitou essa alteração, ignore esta mensagem.`,
    });
  }

  async passwordChanged(): Promise<RenderedEmailTemplate> {
    return this.buildEmail({
      templateName: "password-changed.html",
      title: "Senha alterada — Minha Carteira",
      preheader: "Sua senha do Minha Carteira foi alterada.",
      text: "Sua senha foi alterada. Se você não reconhece essa alteração, solicite uma nova redefinição de senha e revise a segurança da sua conta.",
    });
  }

  async accountReactivation(reactivationUrl: string): Promise<RenderedEmailTemplate> {
    const safeUrl = validateLink(reactivationUrl);
    return this.buildEmail({
      templateName: "account-reactivation.html",
      title: "Reativação da conta — Minha Carteira",
      preheader: "Confirme a reativação da sua conta.",
      variables: { REACTIVATION_URL: safeUrl },
      text: `Para reativar sua conta, acesse: ${safeUrl}\n\nSe você não solicitou essa alteração, ignore esta mensagem.`,
    });
  }

  async accountDeleted(name: string): Promise<RenderedEmailTemplate> {
    const safeName = name.trim() || "usuário";
    return this.buildEmail({
      templateName: "account-deleted.html",
      title: "Conta excluída definitivamente — Minha Carteira",
      preheader: "Sua conta inativa há mais de 30 dias foi excluída.",
      variables: { USER_NAME: safeName },
      text: `Olá, ${safeName}. Como sua conta no Minha Carteira permaneceu desativada por mais de 30 dias sem reativação, realizamos a exclusão definitiva dos seus dados.\n\nCaso deseje utilizar a plataforma novamente no futuro, será necessário criar uma nova conta.`,
    });
  }

  async mfaCode(code: string, expiresInMinutes: number): Promise<RenderedEmailTemplate> {
    const trimmedCode = code.trim();
    if (!trimmedCode) throw new Error("O código de verificação é obrigatório.");
    if (!Number.isInteger(expiresInMinutes) || expiresInMinutes < 1) {
      throw new Error("O tempo de expiração do código deve ser um inteiro positivo.");
    }
    return this.buildEmail({
      templateName: "mfa-code.html",
      title: "Código de verificação — Minha Carteira",
      preheader: `Use o código ${trimmedCode} para continuar no Minha Carteira.`,
      variables: {
        CODE: trimmedCode,
        EXPIRES_IN_MINUTES: String(expiresInMinutes),
      },
      text: `Seu código de verificação do Minha Carteira é: ${trimmedCode}\n\nEste código expira em ${expiresInMinutes} minutos.\nSe você não solicitou este código, ignore esta mensagem.`,
    });
  }

  async friendRequest(input: {
    recipientName: string;
    requesterName: string;
    requesterUsername: string;
    friendsUrl: string;
  }): Promise<RenderedEmailTemplate> {
    const recipientName = input.recipientName.trim() || "usuário";
    const requesterName = input.requesterName.trim();
    const requesterUsername = input.requesterUsername.trim();
    if (!requesterName || !requesterUsername) {
      throw new Error("Os dados de quem enviou o convite de amizade são obrigatórios.");
    }
    const safeUrl = validateLink(input.friendsUrl);
    return this.buildEmail({
      templateName: "friend-request.html",
      title: "Novo convite de amizade — Minha Carteira",
      preheader: `${requesterName} (@${requesterUsername}) enviou um convite de amizade para você.`,
      variables: {
        RECIPIENT_NAME: recipientName,
        REQUESTER_NAME: requesterName,
        REQUESTER_USERNAME: requesterUsername,
        FRIENDS_URL: safeUrl,
      },
      text: `Olá, ${recipientName}!\n\n${requesterName} (@${requesterUsername}) enviou um convite de amizade para você no Minha Carteira.\n\nAcesse para responder ao convite: ${safeUrl}\n\nSuas contas, saldos e transações permanecem privados.`,
    });
  }

  async accessInvite(input: {
    loginUrl: string;
    expiresInHours: number;
  }): Promise<RenderedEmailTemplate> {
    const safeUrl = validateLink(input.loginUrl);
    if (!Number.isInteger(input.expiresInHours) || input.expiresInHours < 1) {
      throw new Error("A validade do convite em horas deve ser um inteiro positivo.");
    }
    return this.buildEmail({
      templateName: "access-invite.html",
      title: "Você foi convidado para o Minha Carteira",
      preheader: `Seu acesso exclusivo de lançamento é válido por ${input.expiresInHours} horas.`,
      variables: {
        LOGIN_URL: safeUrl,
        EXPIRES_IN_HOURS: String(input.expiresInHours),
      },
      text: `Você foi convidado para acessar o Minha Carteira!\n\nEste convite é válido por ${input.expiresInHours} horas.\n\nAcesse com seu e-mail já preenchido para concluir seu cadastro: ${safeUrl}`,
    });
  }

  private async buildEmail(input: {
    templateName: AuthEmailTemplateName;
    title: string;
    preheader: string;
    text: string;
    variables?: Readonly<Record<string, string>>;
  }): Promise<RenderedEmailTemplate> {
    const [bodyHtml, layoutHtml, logoContent] = await Promise.all([
      this.renderFragment(input.templateName, input.variables),
      this.loadTemplate("layout.html"),
      this.loadLogo(),
    ]);

    const html = replacePlaceholders(layoutHtml, {
      TITLE: escapeHtml(input.title),
      PREHEADER: escapeHtml(input.preheader),
      LOGO_CID: escapeHtml(EMAIL_LOGO_CONTENT_ID),
      CONTENT: bodyHtml,
    });

    return {
      html,
      text: input.text,
      attachments: [
        {
          filename: EMAIL_LOGO_FILENAME,
          content: logoContent,
          contentType: EMAIL_LOGO_CONTENT_TYPE,
          contentId: EMAIL_LOGO_CONTENT_ID,
        },
      ],
    };
  }

  private async renderFragment(
    templateName: AuthEmailTemplateName,
    variables: Readonly<Record<string, string>> = {},
  ): Promise<string> {
    const template = await this.loadTemplate(templateName);
    const escapedVariables = Object.fromEntries(
      Object.entries(variables).map(([key, value]) => [key, escapeHtml(value)]),
    );
    return replacePlaceholders(template, escapedVariables);
  }

  private loadTemplate(templateName: LayoutTemplateName): Promise<string> {
    let templatePromise = this.templateCache.get(templateName);
    if (!templatePromise) {
      templatePromise = readFile(new URL(`./templates/${templateName}`, import.meta.url), "utf8");
      this.templateCache.set(templateName, templatePromise);
    }
    return templatePromise;
  }

  private loadLogo(): Promise<Buffer> {
    if (!this.logoCache) {
      this.logoCache = readFile(
        new URL(`./templates/assets/${EMAIL_LOGO_FILENAME}`, import.meta.url),
      );
    }
    return this.logoCache;
  }
}

function replacePlaceholders(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  const rendered = template.replace(/\{\{([A-Z_]+)\}\}/g, (placeholder, name: string) => {
    const value = values[name];
    if (value === undefined) {
      throw new Error(`O valor do marcador ${placeholder} não foi informado.`);
    }
    return value;
  });

  if (/\{\{[A-Z_]+\}\}/.test(rendered)) {
    throw new Error("O template de e-mail contém marcadores sem substituição.");
  }

  return rendered;
}

function validateLink(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("O link do e-mail é inválido.");
  }

  const localHttp = url.protocol === "http:" && url.hostname === "localhost";
  if (url.protocol !== "https:" && !localHttp) {
    throw new Error("O link do e-mail deve usar HTTPS.");
  }

  return value;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}
