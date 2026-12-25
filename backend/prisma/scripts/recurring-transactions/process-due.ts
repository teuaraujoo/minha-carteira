import "dotenv/config";
import prisma from "../../../src/shared/infrastructure/database/prisma-client.js";
import { createPinoAppLogger } from "../../../src/shared/infrastructure/logging/pino-app-logger.js";
import {
  NotificationsService,
  PrismaNotificationRepository,
} from "../../../src/modules/notifications/index.js";
import {
  InProcessBoundedDispatcher,
  PrismaRecurringProcessingRepository,
  ProcessDueRecurringTransactionsService,
  RECURRING_BATCH_CONCURRENCY,
} from "../../../src/modules/recurring-transactions/index.js";

const logger = createPinoAppLogger({ pretty: false });

try {
  const notificationsService = new NotificationsService(
    new PrismaNotificationRepository(prisma),
    logger,
  );
  const service = new ProcessDueRecurringTransactionsService(
    new PrismaRecurringProcessingRepository(prisma),
    new InProcessBoundedDispatcher(RECURRING_BATCH_CONCURRENCY),
    logger,
    notificationsService,
  );

  const summary = await service.execute(new Date());
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);

  if (summary.rulesFailed > 0) {
    process.exitCode = 1;
  }
} catch (error) {
  logger.error({
    event: "recurring_transactions.process_due.manual_failed",
    module: "recurring-transactions",
    message: "Falha ao executar o processamento manual de transações recorrentes vencidas.",
    error,
  });
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
  await logger.close();
}
