import { Resend } from "resend";
import { AppError, ErrorCode } from "../../../presentation/http/app-error.js";
import type { EmailProvider } from "../../../application/contracts/email-provider.contract.js";
import type {
  AccessInviteEmail,
  AccountDeletedEmail,
  AccountReactivationEmail,
  FriendRequestEmail,
  MfaCodeEmail,
  PasswordChangedEmail,
  PasswordResetEmail,
} from "../../../application/interfaces/auth-emails.interfaces.js";
import { AuthEmailTemplates, type EmailInlineAttachment } from "./auth-email-templates.js";
import {
  OperationalFailureSeverity,
  OperationalFailureSource,
  extractOperationalErrorCode,
  sanitizeOperationalErrorMessage,
  type IOperationalFailureRecorder,
} from "../../../application/observability/operational-failure-recorder.js";

export class ResendEmailProvider implements EmailProvider {
  constructor(
    private readonly client: Pick<Resend, "emails">,
    private readonly sender: string,
    private readonly templates = new AuthEmailTemplates(),
    private readonly failureRecorder?: IOperationalFailureRecorder,
  ) {
    if (!sender.trim()) throw new Error("O remetente do e-mail é obrigatório.");
  }

  async sendPasswordReset(input: PasswordResetEmail): Promise<void> {
    const content = await this.templates.passwordReset(input.resetUrl);
    await this.send({
      operation: "sendPasswordReset",
      to: input.email,
      subject: "Redefinição de senha — Minha Carteira",
      ...content,
    });
  }

  async sendPasswordChanged(input: PasswordChangedEmail): Promise<void> {
    const content = await this.templates.passwordChanged();
    await this.send({
      operation: "sendPasswordChanged",
      to: input.email,
      subject: "Senha alterada — Minha Carteira",
      ...content,
    });
  }

  async sendAccountReactivation(input: AccountReactivationEmail): Promise<void> {
    const content = await this.templates.accountReactivation(input.reactivationUrl);
    await this.send({
      operation: "sendAccountReactivation",
      to: input.email,
      subject: "Reativação da conta — Minha Carteira",
      ...content,
    });
  }

  async sendMfaCode(input: MfaCodeEmail): Promise<void> {
    const content = await this.templates.mfaCode(input.code, input.expiresInMinutes);
    await this.send({
      operation: "sendMfaCode",
      to: input.email,
      subject: "Código de verificação — Minha Carteira",
      ...content,
    });
  }

  async sendFriendRequest(input: FriendRequestEmail): Promise<void> {
    const content = await this.templates.friendRequest({
      recipientName: input.recipientName,
      requesterName: input.requesterName,
      requesterUsername: input.requesterUsername,
      friendsUrl: input.friendsUrl,
    });
    await this.send({
      operation: "sendFriendRequest",
      to: input.email,
      subject: "Novo convite de amizade — Minha Carteira",
      ...content,
    });
  }

  async sendAccountDeleted(input: AccountDeletedEmail): Promise<void> {
    const content = await this.templates.accountDeleted(input.name);
    await this.send({
      operation: "sendAccountDeleted",
      to: input.email,
      subject: "Conta excluída definitivamente — Minha Carteira",
      ...content,
    });
  }

  async sendAccessInvite(input: AccessInviteEmail): Promise<void> {
    const content = await this.templates.accessInvite({
      loginUrl: input.loginUrl,
      expiresInHours: input.expiresInHours,
    });
    await this.send({
      operation: "sendAccessInvite",
      to: input.email,
      subject: "Você foi convidado para o Minha Carteira",
      ...content,
    });
  }

  private async send(input: {
    operation: string;
    to: string;
    subject: string;
    text: string;
    html: string;
    attachments?: EmailInlineAttachment[];
  }): Promise<void> {
    let errorCode: string | null = null;
    let providerStatusCode: number | null = null;
    let providerReason: string | null = null;

    try {
      const result = await this.client.emails.send({
        from: this.sender,
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
        ...(input.attachments?.length ? { attachments: input.attachments } : {}),
      });
      if (result.error || !result.data?.id) {
        const errorObj =
          result.error && typeof result.error === "object"
            ? (result.error as { name?: unknown; message?: unknown; statusCode?: unknown })
            : null;
        providerReason =
          typeof errorObj?.name === "string" && errorObj.name.trim()
            ? errorObj.name.trim()
            : "unknown_provider_error";
        providerStatusCode =
          typeof errorObj?.statusCode === "number" && Number.isFinite(errorObj.statusCode)
            ? errorObj.statusCode
            : null;
        errorCode = providerReason;
        const providerMessage =
          typeof errorObj?.message === "string" ? errorObj.message.trim() : "";
        const reasonHeader = providerStatusCode
          ? `${providerReason} / HTTP ${providerStatusCode}`
          : providerReason;
        const detailSuffix = providerMessage ? `: ${providerMessage}` : "";
        throw new Error(`O Resend não confirmou o envio (${reasonHeader})${detailSuffix}`);
      }
    } catch (error) {
      await this.failureRecorder?.record({
        source: OperationalFailureSource.EMAIL,
        severity: OperationalFailureSeverity.ERROR,
        operation: input.operation,
        errorCode: errorCode ?? extractOperationalErrorCode(error),
        errorMessage: sanitizeOperationalErrorMessage(error),
        metadata: {
          subject: input.subject,
          providerReason,
          statusCode: providerStatusCode,
        },
      });
      throw new AppError({
        status: 502,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Não foi possível enviar o e-mail de autenticação.",
        cause: error,
      });
    }
  }
}
