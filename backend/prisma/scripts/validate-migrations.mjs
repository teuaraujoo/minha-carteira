import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.resolve(__dirname, "..", "migrations");

// Migrations anteriores a esta data já foram aplicadas antes da adoção formal
// da convenção de transação explícita + registro idempotente + down.sql.
const STRICT_CONVENTION_CUTOFF = "20261224200000";
const FOLDER_NAME_REGEX = /^(\d{14})_[a-z0-9_]+$/;
const CHECKSUM_REGEX = /'(manual_sql_[^']+)'/;

const errors = [];
let checkedCount = 0;
let strictCount = 0;

if (!fs.existsSync(migrationsDir)) {
  console.error(`Diretório de migrations não encontrado: ${migrationsDir}`);
  process.exit(1);
}

const entries = fs
  .readdirSync(migrationsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

for (const folder of entries) {
  checkedCount += 1;
  const folderPath = path.join(migrationsDir, folder);
  const match = folder.match(FOLDER_NAME_REGEX);

  if (!match) {
    errors.push(`[${folder}] Nome da pasta fora do padrão YYYYMMDDHHMMSS_nome_snake_case.`);
    continue;
  }

  const timestamp = match[1];
  const migrationPath = path.join(folderPath, "migration.sql");
  const downPath = path.join(folderPath, "down.sql");

  if (!fs.existsSync(migrationPath)) {
    errors.push(`[${folder}] Arquivo migration.sql ausente.`);
    continue;
  }

  const migrationSql = fs.readFileSync(migrationPath, "utf8").trim();
  if (!migrationSql) {
    errors.push(`[${folder}] Arquivo migration.sql está vazio.`);
    continue;
  }

  if (timestamp >= STRICT_CONVENTION_CUTOFF) {
    strictCount += 1;

    const hasBegin = /\bBEGIN\s*;/i.test(migrationSql);
    const hasCommit = /\bCOMMIT\s*;/i.test(migrationSql);
    if (!hasBegin || !hasCommit) {
      errors.push(`[${folder}] migration.sql deve encapsular as alterações em BEGIN; ... COMMIT;.`);
    }

    const hasMigrationRegistration =
      /_prisma_migrations/i.test(migrationSql) && /NOT\s+EXISTS/i.test(migrationSql);
    if (!hasMigrationRegistration) {
      errors.push(
        `[${folder}] migration.sql deve conter registro idempotente em _prisma_migrations (com NOT EXISTS).`,
      );
    }

    const checksumMatch = migrationSql.match(CHECKSUM_REGEX);
    if (checksumMatch && checksumMatch[1].length > 64) {
      errors.push(
        `[${folder}] Checksum '${checksumMatch[1]}' excede o limite de 64 caracteres da coluna _prisma_migrations.checksum (${checksumMatch[1].length}).`,
      );
    }

    if (!fs.existsSync(downPath)) {
      errors.push(`[${folder}] Arquivo down.sql ausente.`);
    } else {
      const downSql = fs.readFileSync(downPath, "utf8").trim();
      if (!downSql) {
        errors.push(`[${folder}] Arquivo down.sql está vazio.`);
      } else {
        if (!/\bBEGIN\s*;/i.test(downSql) || !/\bCOMMIT\s*;/i.test(downSql)) {
          errors.push(`[${folder}] down.sql deve encapsular o rollback em BEGIN; ... COMMIT;.`);
        }
        if (!/DELETE\s+FROM\s+"?_prisma_migrations"?/i.test(downSql)) {
          errors.push(`[${folder}] down.sql deve remover o registro correspondente de _prisma_migrations.`);
        }
      }
    }
  }
}

if (errors.length > 0) {
  console.error("Falha na validação estática das migrations SQL:");
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
  process.exit(1);
}

console.log(
  `Validação de migrations SQL concluída com sucesso (${checkedCount} migrations verificadas, ${strictCount} sob regra estrita).`,
);
