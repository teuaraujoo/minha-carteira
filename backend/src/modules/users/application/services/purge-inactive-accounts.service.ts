import type { EmailProvider } from "../../../../shared/application/contracts/email-provider.contract.js";
import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import type { StorageOperations } from "../../../storage/domain/interfaces/storage.interfaces.js";
import type { IInactiveAccountPurgeRepository } from "../../domain/interfaces/inactive-account-purge.repository.interface.js";

const INACTIVITY_RETENTION_DAYS = 30;
const PURGE_BATCH_SIZE = 50;

export interface PurgeInactiveAccountsSummary {
  cutoffDate: string;
  processedCount: number;
  deletedCount: number;
  deferredCount: number;
  failedCount: number;
  transferredGroupsCount: number;
  emailFailedCount: number;
}

export class PurgeInactiveAccountsService {
  constructor(
    private readonly repository: IInactiveAccountPurgeRepository,
    private readonly storage: Pick<StorageOperations, "delete">,
    private readonly emailProvider: Pick<EmailProvider, "sendAccountDeleted">,
    private readonly logger: AppLogger,
  ) {}

  async purgeExpiredAccounts(now: Date = new Date()): Promise<PurgeInactiveAccountsSummary> {
    const cutoffDate = new Date(now.getTime() - INACTIVITY_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const excludeUserIds: string[] = [];

    let processedCount = 0;
    let deletedCount = 0;
    let deferredCount = 0;
    let failedCount = 0;
    let transferredGroupsCount = 0;
    let emailFailedCount = 0;

    this.logger.info({
      event: "users.purge_inactive.started",
      module: "users",
      message: `Iniciando expurgo de contas inativas anteriores a ${cutoffDate.toISOString()}.`,
    });

    while (true) {
      const batch = await this.repository.findInactiveUsersBatch({
        cutoffDate,
        limit: PURGE_BATCH_SIZE,
        excludeUserIds,
      });

      if (batch.length === 0) {
        break;
      }

      for (const candidate of batch) {
        processedCount += 1;

        try {
          const files = await this.repository.listUserStoredFiles(candidate.id);
          for (const file of files) {
            await this.storage.delete(file.storageKey);
          }
        } catch (error) {
          deferredCount += 1;
          excludeUserIds.push(candidate.id);
          this.logger.error({
            event: "users.purge_inactive.storage_deferred",
            module: "users",
            message: `Falha ao remover arquivos no R2 para o usuário ${candidate.id}; exclusão adiada para o próximo ciclo.`,
            error,
          });
          continue;
        }

        try {
          const result = await this.repository.purgeUserAccount(candidate.id);
          deletedCount += 1;
          transferredGroupsCount += result.transferredGroupsCount;
        } catch (error) {
          failedCount += 1;
          excludeUserIds.push(candidate.id);
          this.logger.error({
            event: "users.purge_inactive.db_failed",
            module: "users",
            message: `Falha ao excluir definitivamente a conta ${candidate.id} no banco de dados.`,
            error,
          });
          continue;
        }

        try {
          await this.emailProvider.sendAccountDeleted({
            email: candidate.email,
            name: candidate.name,
          });
        } catch (error) {
          emailFailedCount += 1;
          this.logger.warn({
            event: "users.purge_inactive.email_failed",
            module: "users",
            message: `Conta ${candidate.id} excluída, mas falhou o envio do e-mail de notificação.`,
            error,
          });
        }
      }
    }

    const summary: PurgeInactiveAccountsSummary = {
      cutoffDate: cutoffDate.toISOString(),
      processedCount,
      deletedCount,
      deferredCount,
      failedCount,
      transferredGroupsCount,
      emailFailedCount,
    };

    this.logger.info({
      event: "users.purge_inactive.completed",
      module: "users",
      message: `Expurgo concluído: ${deletedCount} excluída(s), ${deferredCount} adiada(s), ${failedCount} falha(s), ${transferredGroupsCount} grupo(s) transferido(s).`,
    });

    return summary;
  }
}
