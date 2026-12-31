export enum OperationalFailureSource {
  EMAIL = "EMAIL",
  NOTIFICATION = "NOTIFICATION",
  RECURRING_PROCESSING = "RECURRING_PROCESSING",
  ACCOUNT_PURGE = "ACCOUNT_PURGE",
}

export enum OperationalFailureSeverity {
  WARNING = "WARNING",
  ERROR = "ERROR",
}

export interface RecordOperationalFailureInput {
  source: OperationalFailureSource;
  severity?: OperationalFailureSeverity;
  operation: string;
  userId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  errorCode?: string | null;
  errorMessage: string;
  metadata?: Record<string, unknown> | null;
}

export interface IOperationalFailureRecorder {
  record(input: RecordOperationalFailureInput): Promise<void>;
}

export const MAX_OPERATIONAL_FAILURE_MESSAGE_LENGTH = 500;
export const MAX_OPERATIONAL_FAILURE_OPERATION_LENGTH = 80;
export const MAX_OPERATIONAL_FAILURE_CODE_LENGTH = 80;
export const MAX_OPERATIONAL_FAILURE_ENTITY_TYPE_LENGTH = 50;

const SENSITIVE_KEY_EXACT = new Set([
  "code",
  "otp",
  "pin",
  "pass",
  "pwd",
  "key",
  "secret",
  "token",
  "cookie",
  "cookies",
  "authorization",
  "setcookie",
]);

const SENSITIVE_KEY_SUBSTRINGS = [
  "password",
  "secret",
  "token",
  "cookie",
  "authorization",
  "reseturl",
  "reactivationurl",
  "apikey",
  "privatekey",
  "credential",
  "mfacode",
  "secrethash",
];

function isSensitiveMetadataKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!normalized) return false;
  if (SENSITIVE_KEY_EXACT.has(normalized)) return true;
  return SENSITIVE_KEY_SUBSTRINGS.some((fragment) => normalized.includes(fragment));
}

function sanitizeMetadataValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  }
  if (typeof value !== "object") return undefined;
  if (depth >= 6 || seen.has(value)) return "[Truncated]";

  seen.add(value);
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeMetadataValue(item, depth + 1, seen))
      .filter((item) => item !== undefined);
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (isSensitiveMetadataKey(key)) {
      continue;
    }
    const cleanEntry = sanitizeMetadataValue(entry, depth + 1, seen);
    if (cleanEntry !== undefined) {
      sanitized[key] = cleanEntry;
    }
  }
  return sanitized;
}

export function sanitizeOperationalErrorMessage(error: unknown): string {
  let raw = "";
  if (error instanceof Error) {
    raw = error.message;
  } else if (typeof error === "string") {
    raw = error;
  } else if (error !== null && error !== undefined) {
    try {
      raw = String(error);
    } catch {
      raw = "";
    }
  }

  const collapsed = raw.replace(/[\r\n\t]+/g, " ").trim();
  const normalized = collapsed || "Erro operacional não especificado.";
  if (normalized.length <= MAX_OPERATIONAL_FAILURE_MESSAGE_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, MAX_OPERATIONAL_FAILURE_MESSAGE_LENGTH - 3)}...`;
}

export function sanitizeOperationalMetadata(
  metadata: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }
  const clean = sanitizeMetadataValue(metadata, 0, new WeakSet<object>());
  if (!clean || typeof clean !== "object" || Array.isArray(clean)) {
    return null;
  }
  return clean as Record<string, unknown>;
}

export function extractOperationalErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as { code?: unknown; name?: unknown; statusCode?: unknown; status?: unknown };
  if (typeof candidate.code === "string" && candidate.code.trim()) {
    return candidate.code.trim().slice(0, MAX_OPERATIONAL_FAILURE_CODE_LENGTH);
  }
  if (typeof candidate.statusCode === "number" && Number.isFinite(candidate.statusCode)) {
    return `HTTP_${candidate.statusCode}`.slice(0, MAX_OPERATIONAL_FAILURE_CODE_LENGTH);
  }
  if (typeof candidate.status === "number" && Number.isFinite(candidate.status)) {
    return `HTTP_${candidate.status}`.slice(0, MAX_OPERATIONAL_FAILURE_CODE_LENGTH);
  }
  if (typeof candidate.name === "string" && candidate.name.trim() && candidate.name !== "Error") {
    return candidate.name.trim().slice(0, MAX_OPERATIONAL_FAILURE_CODE_LENGTH);
  }
  return null;
}

export const noopOperationalFailureRecorder: IOperationalFailureRecorder = {
  record: async () => undefined,
};
