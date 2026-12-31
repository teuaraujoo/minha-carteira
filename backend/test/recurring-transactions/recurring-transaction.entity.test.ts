import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_RECURRING_AMOUNT,
  RecurringTransaction,
  validateRecurringCivilDate,
} from "../../src/modules/recurring-transactions/domain/entities/recurring-transaction.entity.js";
import {
  RecurringFrequency,
  RecurringTransactionStatus,
  TransactionType,
} from "../../src/modules/recurring-transactions/domain/enums/recurring-transaction.enums.js";
import {
  createRecurringTransactionSchema,
  updateRecurringTransactionSchema,
} from "../../src/modules/recurring-transactions/presentation/schemas/recurring-transactions.schemas.js";

const now = new Date("2026-11-30T10:00:00.000Z");
const userId = "11111111-1111-4111-8111-111111111111";
const accountId = "22222222-2222-4222-8222-222222222222";
const categoryId = "33333333-3333-4333-8333-333333333333";

test("RecurringTransaction.create normaliza campos opcionais e define nextRunDate = startDate e status ACTIVE", () => {
  const recurring = RecurringTransaction.create({
    userId,
    accountId,
    categoryId: "   ",
    name: "  Salário mensal  ",
    description: "   ",
    amount: 7500.5,
    type: TransactionType.INCOME,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-05",
    now,
  });

  assert.equal(recurring.name, "Salário mensal");
  assert.equal(recurring.categoryId, null);
  assert.equal(recurring.description, null);
  assert.equal(recurring.interval, 1);
  assert.equal(recurring.startDate, "2026-12-05");
  assert.equal(recurring.endDate, null);
  assert.equal(recurring.nextRunDate, "2026-12-05");
  assert.equal(recurring.status, RecurringTransactionStatus.ACTIVE);
  assert.equal(recurring.inactivatedAt, null);
  assert.equal(recurring.deletedAt, null);
});

test("RecurringTransaction rejeita nome curto/longo, valor inválido, intervalo fora da faixa e datas inconsistentes", () => {
  for (const invalidName of ["", " ", "A", "x".repeat(81)]) {
    assert.throws(() =>
      RecurringTransaction.create({
        userId,
        accountId,
        name: invalidName,
        amount: 100,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2026-12-01",
        now,
      }),
    );
  }

  for (const invalidAmount of [0, -50, Number.NaN, Number.POSITIVE_INFINITY, 10.123, 1_000_000_000_000]) {
    assert.throws(() =>
      RecurringTransaction.create({
        userId,
        accountId,
        name: "Internet fibra",
        amount: invalidAmount,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2026-12-01",
        now,
      }),
    );
  }

  for (const invalidInterval of [0, -1, 366, 1.5, Number.NaN]) {
    assert.throws(() =>
      RecurringTransaction.create({
        userId,
        accountId,
        name: "Academia",
        amount: 120,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        interval: invalidInterval,
        startDate: "2026-12-01",
        now,
      }),
    );
  }

  for (const invalidDate of ["01/12/2026", "2026-02-29", "2026-04-31", "2026-13-01"]) {
    assert.throws(() => validateRecurringCivilDate(invalidDate));
  }

  // endDate anterior a startDate
  assert.throws(
    () =>
      RecurringTransaction.create({
        userId,
        accountId,
        name: "Parcela",
        amount: 250,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2026-12-10",
        endDate: "2026-12-09",
        now,
      }),
    /data final/i,
  );

  // description acima de 500 caracteres
  assert.throws(() =>
    RecurringTransaction.create({
      userId,
      accountId,
      name: "Assinatura",
      description: "a".repeat(501),
      amount: 49.9,
      type: TransactionType.EXPENSE,
      frequency: RecurringFrequency.MONTHLY,
      startDate: "2026-12-01",
      now,
    }),
  );
});

test("RecurringTransaction.updateDetails ajusta nextRunDate ao alterar startDate e valida datas", () => {
  const recurring = RecurringTransaction.create({
    userId,
    accountId,
    categoryId,
    name: "Aluguel",
    amount: 2200,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-05",
    now,
  });

  // Quando nextRunDate ainda é igual a startDate, mudar startDate recalcula nextRunDate.
  recurring.updateDetails({ startDate: "2026-12-10" }, new Date("2026-11-30T11:00:00.000Z"));
  assert.equal(recurring.startDate, "2026-12-10");
  assert.equal(recurring.nextRunDate, "2026-12-10");

  // Quando nextRunDate avança explicitamente, recuar startDate mantém nextRunDate.
  recurring.updateDetails({ nextRunDate: "2027-01-10" }, new Date("2026-11-30T11:05:00.000Z"));
  recurring.updateDetails({ startDate: "2026-12-01" }, new Date("2026-11-30T11:10:00.000Z"));
  assert.equal(recurring.startDate, "2026-12-01");
  assert.equal(recurring.nextRunDate, "2027-01-10");

  // Avançar startDate além de nextRunDate puxa nextRunDate para o novo startDate.
  recurring.updateDetails({ startDate: "2027-02-01" }, new Date("2026-11-30T11:15:00.000Z"));
  assert.equal(recurring.nextRunDate, "2027-02-01");

  // Rejeita nextRunDate anterior a startDate.
  assert.throws(
    () => recurring.updateDetails({ nextRunDate: "2027-01-20" }, new Date("2026-11-30T11:20:00.000Z")),
    /próxima ocorrência/i,
  );

  // Rejeita nextRunDate posterior a endDate (tanto ao mover nextRunDate quanto ao recuar endDate).
  recurring.updateDetails({ endDate: "2027-06-01" }, new Date("2026-11-30T11:22:00.000Z"));
  assert.throws(
    () => recurring.updateDetails({ nextRunDate: "2027-06-02" }, new Date("2026-11-30T11:25:00.000Z")),
    /posterior à data final/i,
  );
  recurring.updateDetails({ nextRunDate: "2027-04-01" }, new Date("2026-11-30T11:26:00.000Z"));
  assert.throws(
    () => recurring.updateDetails({ endDate: "2027-03-15" }, new Date("2026-11-30T11:27:00.000Z")),
    /posterior à data final/i,
  );

  // Schema PATCH rejeita combinações inválidas de datas enviadas juntas.
  const invalidPatchDates = updateRecurringTransactionSchema.safeParse({
    endDate: "2027-03-01",
    nextRunDate: "2027-03-02",
  });
  assert.equal(invalidPatchDates.success, false);
});

test("RecurringTransaction permite estado INACTIVE sem conta (conta excluída), mas exige conta ativa para estar ACTIVE ou reativar", () => {
  // Recorrência ativa sem conta é inválida.
  assert.throws(
    () =>
      new RecurringTransaction({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        userId,
        accountId: null,
        categoryId: null,
        name: "Sem conta ativa",
        description: null,
        amount: 100,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        interval: 1,
        startDate: "2026-12-01",
        endDate: null,
        nextRunDate: "2026-12-01",
        status: RecurringTransactionStatus.ACTIVE,
        inactivatedAt: null,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      }),
    /conta vinculada/i,
  );

  // Recorrência inativa sem conta é permitida (após exclusão da conta), mas não pode reativar sem nova conta.
  const orphaned = new RecurringTransaction({
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    userId,
    accountId: null,
    categoryId: null,
    name: "Conta excluída",
    description: null,
    amount: 100,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    interval: 1,
    startDate: "2026-12-01",
    endDate: null,
    nextRunDate: "2026-12-01",
    status: RecurringTransactionStatus.INACTIVE,
    inactivatedAt: now,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  });
  assert.equal(orphaned.accountId, null);
  assert.throws(() => orphaned.reactivate(new Date("2026-12-01T10:00:00.000Z")), /Vincule uma conta ativa/i);

  // Após vincular conta via updateDetails, pode reativar normalmente.
  orphaned.updateDetails({ accountId }, new Date("2026-12-01T10:05:00.000Z"));
  orphaned.reactivate(new Date("2026-12-01T10:10:00.000Z"));
  assert.equal(orphaned.status, RecurringTransactionStatus.ACTIVE);
});

test("RecurringTransaction.deactivate, reactivate e softDelete respeitam transições de estado", () => {
  const recurring = RecurringTransaction.create({
    userId,
    accountId,
    name: "Streaming",
    amount: 39.9,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-01",
    now,
  });

  const t1 = new Date("2026-11-30T12:00:00.000Z");
  recurring.deactivate(t1);
  assert.equal(recurring.status, RecurringTransactionStatus.INACTIVE);
  assert.equal(recurring.inactivatedAt?.toISOString(), t1.toISOString());
  assert.throws(() => recurring.deactivate(t1), /já está inativa/i);

  const t2 = new Date("2026-11-30T13:00:00.000Z");
  recurring.reactivate(t2);
  assert.equal(recurring.status, RecurringTransactionStatus.ACTIVE);
  assert.equal(recurring.inactivatedAt, null);
  assert.throws(() => recurring.reactivate(t2), /já está ativa/i);

  const t3 = new Date("2026-11-30T14:00:00.000Z");
  recurring.softDelete(t3);
  assert.equal(recurring.deletedAt?.toISOString(), t3.toISOString());
  assert.throws(() => recurring.softDelete(t3), /já foi excluída/i);
  assert.throws(() => recurring.updateDetails({ name: "Alterado" }, t3), /excluída/i);
  assert.throws(() => recurring.deactivate(t3), /excluída/i);
  assert.throws(() => recurring.reactivate(t3), /excluída/i);
});

test("RecurringTransaction e schemas Zod aceitam valores válidos com 2 casas decimais até MAX_RECURRING_AMOUNT e rejeitam mais de 2 casas", () => {
  const validAmounts = [0.01, 10000000.03, 555555555555.55, MAX_RECURRING_AMOUNT];
  for (const validAmount of validAmounts) {
    const entity = RecurringTransaction.create({
      userId,
      accountId,
      name: "Contrato de longo prazo",
      amount: validAmount,
      type: TransactionType.EXPENSE,
      frequency: RecurringFrequency.MONTHLY,
      startDate: "2026-12-01",
      now,
    });
    assert.equal(entity.amount, validAmount);

    const createParsed = createRecurringTransactionSchema.safeParse({
      accountId,
      name: "Contrato de longo prazo",
      amount: validAmount,
      type: TransactionType.EXPENSE,
      frequency: RecurringFrequency.MONTHLY,
      startDate: "2026-12-01",
    });
    assert.equal(createParsed.success, true, `Esperava sucesso para amount=${validAmount}`);

    const updateParsed = updateRecurringTransactionSchema.safeParse({
      amount: validAmount,
    });
    assert.equal(updateParsed.success, true, `Esperava sucesso no PATCH para amount=${validAmount}`);
  }

  const invalidDecimalAmounts = [10.123, 0.001, 1.005];
  for (const invalidAmount of invalidDecimalAmounts) {
    assert.throws(
      () =>
        RecurringTransaction.create({
          userId,
          accountId,
          name: "Valor inválido",
          amount: invalidAmount,
          type: TransactionType.EXPENSE,
          frequency: RecurringFrequency.MONTHLY,
          startDate: "2026-12-01",
          now,
        }),
      /2 casas decimais/i,
    );

    const createParsed = createRecurringTransactionSchema.safeParse({
      accountId,
      name: "Valor inválido",
      amount: invalidAmount,
      type: TransactionType.EXPENSE,
      frequency: RecurringFrequency.MONTHLY,
      startDate: "2026-12-01",
    });
    assert.equal(createParsed.success, false, `Esperava falha para amount=${invalidAmount}`);

    const updateParsed = updateRecurringTransactionSchema.safeParse({
      amount: invalidAmount,
    });
    assert.equal(updateParsed.success, false, `Esperava falha no PATCH para amount=${invalidAmount}`);
  }
});

test("RecurringTransaction.advanceAfterOccurrence avança agenda ou encerra como CLOSED e bloqueia edições em CLOSED", () => {
  const recurring = RecurringTransaction.create({
    userId,
    accountId,
    name: "Parcelamento 2x",
    amount: 300,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-01",
    endDate: "2027-01-01",
    now,
  });

  recurring.advanceAfterOccurrence("2027-01-01", new Date("2026-12-01T06:00:00.000Z"));
  assert.equal(recurring.nextRunDate, "2027-01-01");
  assert.equal(recurring.status, RecurringTransactionStatus.ACTIVE);

  recurring.advanceAfterOccurrence(null, new Date("2027-01-01T06:00:00.000Z"));
  assert.equal(recurring.status, RecurringTransactionStatus.CLOSED);
  assert.equal(recurring.nextRunDate, "2027-01-01");

  assert.throws(
    () => recurring.updateDetails({ name: "Novo nome" }, new Date("2027-01-02T06:00:00.000Z")),
    /encerrada/i,
  );
  assert.throws(
    () => recurring.deactivate(new Date("2027-01-02T06:00:00.000Z")),
    /encerrada/i,
  );
  assert.throws(
    () => recurring.reactivate(new Date("2027-01-02T06:00:00.000Z")),
    /encerrada/i,
  );
});

test("RecurringTransaction suporta TRANSFER com conta de destino e limpa destinationAccountId ao mudar para INCOME/EXPENSE", () => {
  const destinationAccountId = "99999999-9999-4999-8999-999999999999";

  const transfer = RecurringTransaction.create({
    userId,
    accountId,
    destinationAccountId,
    name: "Aporte automático",
    amount: 750,
    type: TransactionType.TRANSFER,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-05",
    now,
  });
  assert.equal(transfer.destinationAccountId, destinationAccountId);

  // Mudar para EXPENSE sem passar destinationAccountId limpa destinationAccountId para null.
  transfer.updateDetails(
    { type: TransactionType.EXPENSE },
    new Date("2026-12-01T10:00:00.000Z"),
  );
  assert.equal(transfer.type, TransactionType.EXPENSE);
  assert.equal(transfer.destinationAccountId, null);

  // Mudar de volta para TRANSFER exige destinationAccountId.
  assert.throws(
    () =>
      transfer.updateDetails(
        { type: TransactionType.TRANSFER },
        new Date("2026-12-01T10:05:00.000Z"),
      ),
    /conta de destino é obrigatória/i,
  );

  // Schemas Zod validam obrigatoriedade e distinção de contas em TRANSFER.
  const missingDest = createRecurringTransactionSchema.safeParse({
    accountId,
    name: "Sem destino",
    amount: 100,
    type: TransactionType.TRANSFER,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-05",
  });
  assert.equal(missingDest.success, false);

  const sameAcc = createRecurringTransactionSchema.safeParse({
    accountId,
    destinationAccountId: accountId,
    name: "Mesma conta",
    amount: 100,
    type: TransactionType.TRANSFER,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-05",
  });
  assert.equal(sameAcc.success, false);

  const expenseWithDest = createRecurringTransactionSchema.safeParse({
    accountId,
    destinationAccountId,
    name: "Despesa inválida",
    amount: 100,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-05",
  });
  assert.equal(expenseWithDest.success, false);
});
