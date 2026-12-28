import { randomUUID } from "node:crypto";
import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import { sanitizeOperationalMetadata } from "../../../../shared/application/observability/operational-failure-recorder.js";
import type { AdminAuditAction } from "../../domain/enums/admin.enums.js";
import type { IAdminRepository } from "../../domain/interfaces/admin-repository.interface.js";

const MAX_TARGET_TYPE_LENGTH = 50;
const MAX_TARGET_ID_LENGTH = 100;
const MAX_REASON_LENGTH = 300;
const MAX_IP_LENGTH = 64;

export interface RecordAdminAuditInput {
  actorUserId: string | null;
  action: AdminAuditAction;
  targetType: string;
  targetId?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

export class AdminAuditService {
  constructor(
    private readonly repository: Pick<IAdminRepository, "createAuditLog">,
    private readonly logger: AppLogger,
  ) {}

  async record(input: RecordAdminAuditInput): Promise<void> {
    try {
      const sanitizedMetadata = sanitizeOperationalMetadata(input.metadata);
      await this.repository.createAuditLog({
        id: randomUUID(),
        actorUserId: input.actorUserId,
        action: input.action,
        targetType: input.targetType.trim().slice(0, MAX_TARGET_TYPE_LENGTH),
        targetId: input.targetId ? input.targetId.trim().slice(0, MAX_TARGET_ID_LENGTH) : null,
        reason: input.reason ? input.reason.trim().slice(0, MAX_REASON_LENGTH) : null,
        metadata: sanitizedMetadata,
        ipAddress: input.ipAddress ? input.ipAddress.trim().slice(0, MAX_IP_LENGTH) : null,
      });
    } catch (error) {
      this.logger.warn({
        event: "admin.audit.write_failed",
        module: "admin",
        message: "Falha ao registrar trilha de auditoria administrativa.",
        context: {
          operation: input.action,
          ...(input.actorUserId ? { userId: input.actorUserId } : {}),
        },
        error,
      });
    }
  }
}
