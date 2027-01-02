import { register } from "node:module";

const hookSource = `
  export async function load(url, context, nextLoad) {
    if (url.endsWith("/app/compositon-root.ts") || url.endsWith("/app/compositon-root.js")) {
      return {
        format: "module",
        shortCircuit: true,
        source: \`
          import { EventEmitter } from "node:events";
          import { createPinoAppLogger } from "../shared/infrastructure/logging/pino-app-logger.js";

          function emit(record) {
            process.stdout.write(JSON.stringify(record) + "\\\\n");
          }

          export function createCompositionRoot() {
            const mode = process.env.SERVER_TEST_MODE;
            if (mode !== "shutdown" && mode !== "error") {
              // Valida LOG_LEVEL usando o configurador real de logger sem abrir pool de banco.
              createPinoAppLogger();
            }
            const logger = {
              info(entry) { emit({ level: "info", ...entry }); },
              warn(entry) { emit({ level: "warn", ...entry }); },
              error(entry) { emit({ level: "error", ...entry }); },
              fatal(entry) {
                emit({
                  level: "fatal",
                  ...entry,
                  error: entry.error instanceof Error ? { message: entry.error.message } : entry.error,
                });
              },
              async close() {
                emit({ level: "info", event: "test.logger.closed", module: "test" });
              },
            };
            const noopScheduler = { start() {}, stop() {} };
            const app = {
              listen(_port, onListening) {
                const server = new EventEmitter();
                server.close = (cb) => {
                  emit({ level: "info", event: "test.server.closed", module: "test" });
                  if (typeof cb === "function") cb();
                };
                queueMicrotask(() => {
                  if (mode === "error") {
                    server.emit("error", new Error("Falha simulada ao iniciar"));
                    return;
                  }
                  if (typeof onListening === "function") onListening();
                  process.emit("SIGINT");
                  process.emit("SIGTERM");
                });
                return server;
              },
            };
            return {
              app,
              logger,
              inactiveAccountsPurgeScheduler: noopScheduler,
              recurringTransactionsScheduler: noopScheduler,
              budgetAutoRenewalScheduler: noopScheduler,
            };
          }
        \`,
      };
    }
    return nextLoad(url, context);
  }
`;

register(`data:text/javascript,${encodeURIComponent(hookSource)}`, import.meta.url);
