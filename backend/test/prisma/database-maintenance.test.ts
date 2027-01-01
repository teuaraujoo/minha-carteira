import assert from "node:assert/strict";
import test from "node:test";
import type { PoolClient } from "pg";
import { REQUIRED_TABLES, RESET_TABLES, quoteIdentifier, resetApplicationData, resetConfirmation, resolveMaintenanceTarget } from "../../prisma/scripts/database-maintenance.js";

const target = resolveMaintenanceTarget({ NODE_ENV: "test", DATABASE_URL: "postgresql://localhost/demo?schema=test_schema" });

function createClient(tables: readonly string[], failOn?: string) {
  const calls: Array<{ sql: string; values: unknown[] | undefined }> = [];
  const query = async (sql: string, values?: unknown[]) => {
    calls.push({ sql, values });
    if (sql === failOn) throw new Error("Violação de chave estrangeira simulada.");
    return sql.startsWith("SELECT")
      ? { rows: tables.map(tablename => ({ tablename })), rowCount: tables.length }
      : { rows: [], rowCount: sql.startsWith("DELETE") ? 2 : null };
  };
  return { client: { query } as unknown as Pick<PoolClient, "query">, calls };
}

test("manutenção rejeita produção, ambiente ausente e DATABASE_URL ausente ou inválida", () => {
  for (const NODE_ENV of [undefined, "", "production"]) {
    assert.throws(() => resolveMaintenanceTarget({ NODE_ENV, DATABASE_URL: "postgres://localhost/demo" }), /produção/);
  }
  assert.throws(() => resolveMaintenanceTarget({ NODE_ENV: "test" }), /DATABASE_URL é obrigatória/);
  for (const value of ["invalid", "https://localhost/demo", "postgres://localhost/", "postgres://localhost/demo?schema=%00"]) {
    assert.throws(() => resolveMaintenanceTarget({ NODE_ENV: "test", DATABASE_URL: value }));
  }
});

test("manutenção resolve o schema selecionado sem enviar o parâmetro Prisma ao pg", () => {
  const resolved = resolveMaintenanceTarget({ NODE_ENV: "staging", DATABASE_URL: "postgres://localhost/demo%20db?schema=isolated&sslmode=require" });
  assert.equal(resolved.database, "demo db");
  assert.equal(resolved.schema, "isolated");
  assert.equal(new URL(resolved.connectionString).searchParams.has("schema"), false);
  assert.equal(new URL(resolved.connectionString).searchParams.get("sslmode"), "require");
  assert.equal(resolveMaintenanceTarget({ NODE_ENV: "development", DATABASE_URL: "postgres://localhost/demo" }).schema, "public");
  assert.equal(quoteIdentifier('schema"; DROP TABLE users;--'), '"schema""; DROP TABLE users;--"');
});

test("confirmação incorreta do reset não envia nenhuma consulta", async () => {
  const { client, calls } = createClient(REQUIRED_TABLES);
  await assert.rejects(resetApplicationData(client, target, "APAGAR outro/public"), /confirmação/);
  assert.deepEqual(calls, []);
});

for (const [name, tables, message] of [
  ["tabela obrigatória ausente", REQUIRED_TABLES.filter(table => table !== "users"), /Tabelas ausentes/],
  ["tabela desconhecida", [...REQUIRED_TABLES, "unrelated_data"], /tabelas não previstas/],
] as const) {
  test(`reset reverte antes de excluir quando há ${name}`, async () => {
    const { client, calls } = createClient(tables);
    await assert.rejects(resetApplicationData(client, target, resetConfirmation(target)), message);
    assert.equal(calls[0]?.sql, "BEGIN");
    assert.equal(calls.at(-1)?.sql, "ROLLBACK");
    assert.equal(calls.some(call => /DELETE|COMMIT/.test(call.sql)), false);
  });
}

test("falha de chave estrangeira reverte a transação sem confirmar exclusões", async () => {
  const failedDelete = 'DELETE FROM "test_schema"."refresh_tokens"';
  const { client, calls } = createClient(RESET_TABLES, failedDelete);
  await assert.rejects(resetApplicationData(client, target, resetConfirmation(target)), /chave estrangeira/);
  assert.equal(calls.at(-1)?.sql, "ROLLBACK");
  assert.equal(calls.some(call => call.sql === "COMMIT" || call.sql.endsWith('."users"')), false);
});

for (const messagingPresent of [true, false]) {
  test(`reset exclui dependentes primeiro e preserva migrations (mensageria=${messagingPresent})`, async () => {
    const tables = RESET_TABLES.filter(table => messagingPresent || table !== "messaging_identities");
    const { client, calls } = createClient([...tables, "_prisma_migrations"]);
    const deleted = await resetApplicationData(client, target, resetConfirmation(target));
    assert.deepEqual(calls.filter(call => call.sql.startsWith("DELETE")).map(call => call.sql), tables.map(table => `DELETE FROM "test_schema"."${table}"`));
    assert.deepEqual(deleted, Object.fromEntries(tables.map(table => [table, 2])));
    assert.deepEqual(calls[1]?.values, ["test_schema"]);
    assert.equal(calls.at(-1)?.sql, "COMMIT");
    assert.equal(calls.some(call => /TRUNCATE|DROP|ALTER|CREATE|_prisma_migrations/.test(call.sql)), false);
  });
}

test("manutenção inclui budgets antes de categories e users no reset", () => {
  assert.equal((REQUIRED_TABLES as readonly string[]).includes("budgets"), true);
  const budgetsIndex = RESET_TABLES.indexOf("budgets");
  const categoriesIndex = RESET_TABLES.indexOf("categories");
  const usersIndex = RESET_TABLES.indexOf("users");
  assert.ok(budgetsIndex >= 0, "budgets deve constar em RESET_TABLES");
  assert.ok(budgetsIndex < categoriesIndex, "budgets deve ser limpa antes de categories");
  assert.ok(budgetsIndex < usersIndex, "budgets deve ser limpa antes de users");
});

test("manutenção inclui recurring_transactions antes de accounts e categories no reset", () => {
  assert.equal((REQUIRED_TABLES as readonly string[]).includes("recurring_transactions"), true);
  const recurringIndex = RESET_TABLES.indexOf("recurring_transactions");
  const categoriesIndex = RESET_TABLES.indexOf("categories");
  const accountsIndex = RESET_TABLES.indexOf("accounts");
  assert.ok(recurringIndex >= 0, "recurring_transactions deve constar em RESET_TABLES");
  assert.ok(recurringIndex < categoriesIndex, "recurring_transactions deve ser limpa antes de categories");
  assert.ok(recurringIndex < accountsIndex, "recurring_transactions deve ser limpa antes de accounts");
});

test("manutenção inclui user_onboardings antes de users no reset", () => {
  assert.equal((REQUIRED_TABLES as readonly string[]).includes("user_onboardings"), true);
  const onboardingIndex = RESET_TABLES.indexOf("user_onboardings");
  const usersIndex = RESET_TABLES.indexOf("users");
  assert.ok(onboardingIndex >= 0, "user_onboardings deve constar em RESET_TABLES");
  assert.ok(onboardingIndex < usersIndex, "user_onboardings deve ser limpa antes de users");
});

test("manutenção inclui access_invites e system_settings antes de users no reset", () => {
  assert.equal((REQUIRED_TABLES as readonly string[]).includes("system_settings"), true);
  assert.equal((REQUIRED_TABLES as readonly string[]).includes("access_invites"), true);
  const accessInvitesIndex = RESET_TABLES.indexOf("access_invites");
  const systemSettingsIndex = RESET_TABLES.indexOf("system_settings");
  const usersIndex = RESET_TABLES.indexOf("users");
  assert.ok(accessInvitesIndex >= 0, "access_invites deve constar em RESET_TABLES");
  assert.ok(systemSettingsIndex >= 0, "system_settings deve constar em RESET_TABLES");
  assert.ok(accessInvitesIndex < usersIndex, "access_invites deve ser limpa antes de users");
  assert.ok(systemSettingsIndex < usersIndex, "system_settings deve ser limpa antes de users");
});

test("manutenção inclui operational_failures e admin_audit_logs antes de users no reset", () => {
  assert.equal((REQUIRED_TABLES as readonly string[]).includes("operational_failures"), true);
  assert.equal((REQUIRED_TABLES as readonly string[]).includes("admin_audit_logs"), true);
  const failuresIndex = RESET_TABLES.indexOf("operational_failures");
  const auditLogsIndex = RESET_TABLES.indexOf("admin_audit_logs");
  const usersIndex = RESET_TABLES.indexOf("users");
  assert.ok(failuresIndex >= 0, "operational_failures deve constar em RESET_TABLES");
  assert.ok(auditLogsIndex >= 0, "admin_audit_logs deve constar em RESET_TABLES");
  assert.ok(failuresIndex < usersIndex, "operational_failures deve ser limpa antes de users");
  assert.ok(auditLogsIndex < usersIndex, "admin_audit_logs deve ser limpa antes de users");
});

test("manutenção inclui user_oauth_accounts antes de users no reset", () => {
  assert.equal((REQUIRED_TABLES as readonly string[]).includes("user_oauth_accounts"), true);
  const oauthAccountsIndex = RESET_TABLES.indexOf("user_oauth_accounts");
  const usersIndex = RESET_TABLES.indexOf("users");
  assert.ok(oauthAccountsIndex >= 0, "user_oauth_accounts deve constar em RESET_TABLES");
  assert.ok(oauthAccountsIndex < usersIndex, "user_oauth_accounts deve ser limpa antes de users");
});
