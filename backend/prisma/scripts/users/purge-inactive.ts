import "dotenv/config";
import { Resend } from "resend";
import prisma from "../../../src/shared/infrastructure/database/prisma-client.js";
import { createPinoAppLogger } from "../../../src/shared/infrastructure/logging/pino-app-logger.js";
import { PrismaOperationalFailureRecorder } from "../../../src/shared/infrastructure/observability/prisma-operational-failure.recorder.js";
import { ResendEmailProvider } from "../../../src/shared/infrastructure/providers/email/resend-email.provider.js";
import {
  PrismaStoredFileRepository,
  R2StorageService,
  StorageService,
  createR2Client,
} from "../../../src/modules/storage/index.js";
import {
  PrismaInactiveAccountPurgeRepository,
  PurgeInactiveAccountsService,
} from "../../../src/modules/users/index.js";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`A variável de ambiente ${name} é obrigatória para executar o expurgo manual.`);
  }
  return value;
}

const logger = createPinoAppLogger({ pretty: false });
const failureRecorder = new PrismaOperationalFailureRecorder(prisma, logger);

try {
  const r2 = createR2Client({
    accessKeyId: requiredEnv("CLOUDFLARE_R2_ACCESS_KEY_ID"),
    secretAccessKey: requiredEnv("CLOUDFLARE_R2_SECRET_ID"),
    endpoint: requiredEnv("CLOUDFLARE_R2_ENDPOINT"),
    bucket: requiredEnv("CLOUDFLARE_R2_BUCKET_NAME"),
  });
  const storageService = new StorageService(
    new PrismaStoredFileRepository(),
    new R2StorageService(r2.client, r2.bucket),
  );
  const emailProvider = new ResendEmailProvider(
    new Resend(requiredEnv("RESEND_API_KEY")),
    requiredEnv("RESEND_FROM_EMAIL"),
    undefined,
    failureRecorder,
  );
  const purgeService = new PurgeInactiveAccountsService(
    new PrismaInactiveAccountPurgeRepository(prisma),
    storageService,
    emailProvider,
    logger,
    failureRecorder,
  );

  const summary = await purgeService.purgeExpiredAccounts(new Date());
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);

  if (summary.deferredCount > 0 || summary.failedCount > 0) {
    process.exitCode = 1;
  }
} catch (error) {
  logger.error({
    event: "users.purge_inactive.manual_failed",
    module: "users",
    message: "Falha ao executar o script manual de exclusão de contas inativas.",
    error,
  });
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
  await logger.close();
}
