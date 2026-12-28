import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "../../../../generated/prisma/client.js";
import {
  OperationalFailureSeverity as PrismaOperationalFailureSeverity,
  OperationalFailureSource as PrismaOperationalFailureSource,
} from "../../../../generated/prisma/enums.js";
import type { AppLogger } from "../../application/logging/app-logger.js";
import {
  MAX_OPERATIONAL_FAILURE_CODE_LENGTH,
  MAX_OPERATIONAL_FAILURE_ENTITY_TYPE_LENGTH,
  MAX_OPERATIONAL_FAILURE_OPERATION_LENGTH,
  OperationalFailureSeverity,
  sanitizeOperationalErrorMessage,
  sanitizeOperationalMetadata,
  type IOperationalFailureRecorder,
  type RecordOperationalFailureInput,
} from "../../application/observability/operational-failure-recorder.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PrismaOperationalFailureClient = Pick<PrismaClient, "operationalFailure">;

function clampOptional(value: string | null | undefined, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

function asUuidOrNull(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return UUID_REGEX.test(trimmed) ? trimmed : null;
}

export class PrismaOperationalFailureRecorder implements IOperationalFailureRecorder {
  constructor(
    private readonly prisma: PrismaOperationalFailureClient,
    private readonly logger: AppLogger,
  ) {}

  async record(input: RecordOperationalFailureInput): Promise<void> {
    try {
      const sanitizedMetadata = sanitizeOperationalMetadata(input.metadata) ?? {};
      const validUserId = asUuidOrNull(input.userId);
      const validEntityId = asUuidOrNull(input.entityId);

      if (input.entityId && !validEntityId) {
        sanitizedMetadata.rawEntityId = String(input.entityId).slice(0, 120);
      }

      const hasMetadata = Object.keys(sanitizedMetadata).length > 0;
      const operation =
        clampOptional(input.operation, MAX_OPERATIONAL_FAILURE_OPERATION_LENGTH) ??
        "unknown_operation";
      const severity =
        input.severity === OperationalFailureSeverity.WARNING
          ? PrismaOperationalFailureSeverity.WARNING
          : PrismaOperationalFailureSeverity.ERROR;

      await this.prisma.operationalFailure.create({
        data: {
          id: randomUUID(),
          source: PrismaOperationalFailureSource[input.source],
          severity,
          operation,
          userId: validUserId,
          entityType: clampOptional(input.entityType, MAX_OPERATIONAL_FAILURE_ENTITY_TYPE_LENGTH),
          entityId: validEntityId,
          errorCode: clampOptional(input.errorCode, MAX_OPERATIONAL_FAILURE_CODE_LENGTH),
          errorMessage: sanitizeOperationalErrorMessage(input.errorMessage),
          metadata: hasMetadata
            ? (sanitizedMetadata as Prisma.InputJsonValue)
            : null,
        } as Prisma.OperationalFailureUncheckedCreateInput,
      });
    } catch (error) {
      // Registro best-effort: nunca propaga exceções para o fluxo chamador.
      this.logger.warn({
        event: "observability.failure_record.failed",
        module: "observability",
        message: "Falha ao persistir registro de erro operacional.",
        context: { operation: input.operation },
        error,
      });
    }
  }
}
