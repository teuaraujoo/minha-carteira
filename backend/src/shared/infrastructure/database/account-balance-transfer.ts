import type { PrismaClient } from "../../../../generated/prisma/client.js";
import { AccountStatus as PrismaAccountStatus } from "../../../../generated/prisma/enums.js";
import { AppError, ErrorCode } from "../../presentation/http/app-error.js";

export interface DualAccountBalanceScope {
  account: Pick<PrismaClient["account"], "update"> & {
    updateMany?: PrismaClient["account"]["updateMany"] | undefined;
  };
}

export interface DualAccountTransferParams {
  userId: string;
  originAccountId: string;
  destinationAccountId: string;
  amount: number;
  direction: "apply" | "revert";
  updatedAt: Date;
  requireActiveAccounts: boolean;
  requireOriginSufficientBalance?: boolean;
  inactiveAccountMessage?: string;
  insufficientBalanceMessage?: string;
}

/**
 * Atualiza os saldos das contas de origem e destino na mesma transação seguindo ordem
 * determinística por UUID para eliminar risco de deadlocks em transferências concorrentes.
 */
export async function applyDualAccountTransferBalances(
  tx: DualAccountBalanceScope,
  params: DualAccountTransferParams,
): Promise<void> {
  if (params.originAccountId === params.destinationAccountId) {
    throw new AppError({
      status: 400,
      code: ErrorCode.VALIDATION_ERROR,
      message: "A conta de destino deve ser diferente da conta de origem.",
    });
  }

  const normalizedAmount = Number(params.amount.toFixed(2));
  const originDelta =
    params.direction === "apply"
      ? { decrement: normalizedAmount }
      : { increment: normalizedAmount };
  const destinationDelta =
    params.direction === "apply"
      ? { increment: normalizedAmount }
      : { decrement: normalizedAmount };

  const operations = [
    {
      accountId: params.originAccountId,
      balanceDelta: originDelta,
      checkBalance:
        params.direction === "apply" && Boolean(params.requireOriginSufficientBalance),
    },
    {
      accountId: params.destinationAccountId,
      balanceDelta: destinationDelta,
      checkBalance: false,
    },
  ].sort((a, b) => (a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : 0));

  for (const op of operations) {
    if (params.requireActiveAccounts && typeof tx.account.updateMany === "function") {
      const updated = await tx.account.updateMany({
        where: {
          id: op.accountId,
          userId: params.userId,
          status: PrismaAccountStatus.ACTIVE,
          ...(op.checkBalance ? { currentBalance: { gte: normalizedAmount } } : {}),
        },
        data: {
          currentBalance: op.balanceDelta,
          updatedAt: params.updatedAt,
        },
      });
      if (updated.count === 0) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: op.checkBalance
            ? (params.insufficientBalanceMessage ??
              "Conta ativa não encontrada ou saldo insuficiente para esta transferência.")
            : (params.inactiveAccountMessage ??
              "Uma das contas vinculadas à transferência está inativa ou não foi encontrada."),
        });
      }
      continue;
    }

    await tx.account.update({
      where: {
        id: op.accountId,
        userId: params.userId,
        ...(params.requireActiveAccounts ? { status: PrismaAccountStatus.ACTIVE } : {}),
      },
      data: {
        currentBalance: op.balanceDelta,
        updatedAt: params.updatedAt,
      },
    });
  }
}
