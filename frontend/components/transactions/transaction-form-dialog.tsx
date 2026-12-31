"use client";

import { useEffect, useId, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import toast from "react-hot-toast";
import { z } from "zod";

import { TRANSACTION_STATUS_META } from "@/components/transactions/transaction-catalog";
import { ApiClientError } from "@/services/api-client";
import type { AccountDto } from "@/services/accounts.service";
import type { CategoryDto } from "@/services/categories.service";
import {
  transactionsService,
  type TransactionDto,
  type TransactionKind,
} from "@/services/transactions.service";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { parseCurrencyInput } from "@/lib/currency-input";
import { cn } from "@/lib/utils";

function parsePositiveCurrencyInput(raw: string): number {
  return parseCurrencyInput(raw);
}

function findDefaultTransferCategoryId(
  categories: CategoryDto[],
): string | null {
  const activeMatch = categories.find(
    (item) =>
      item.status === "ACTIVE" &&
      item.name.trim().toLowerCase() === "transferências",
  );
  return activeMatch?.id ?? null;
}

const transactionFormSchema = z
  .object({
    kind: z.enum(["INCOME", "EXPENSE", "TRANSFER"]),
    description: z
      .string()
      .trim()
      .min(2, "Informe uma descrição com pelo menos 2 caracteres.")
      .max(80, "A descrição deve ter no máximo 80 caracteres."),
    amountText: z
      .string()
      .trim()
      .min(1, "Informe o valor da transação.")
      .refine(
        (value) => {
          const parsed = parsePositiveCurrencyInput(value);
          return Number.isFinite(parsed) && parsed > 0;
        },
        {
          message: "Informe um valor maior que zero (ex.: 250,00).",
        },
      ),
    occurredAt: z.string().trim().min(1, "Informe a data da transação."),
    accountId: z.string().trim().min(1, "Selecione uma conta."),
    destinationAccountId: z.string().trim(),
    categoryId: z.string().trim(),
    status: z.enum(["CONFIRMED", "PENDING"]),
    notes: z
      .string()
      .trim()
      .max(500, "A observação deve ter no máximo 500 caracteres."),
  })
  .superRefine((values, context) => {
    if (values.kind !== "TRANSFER") return;

    if (!values.destinationAccountId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["destinationAccountId"],
        message: "Selecione a conta de destino.",
      });
      return;
    }

    if (values.destinationAccountId === values.accountId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["destinationAccountId"],
        message: "A conta de destino deve ser diferente da conta de origem.",
      });
    }
  });

type TransactionFormValues = z.infer<typeof transactionFormSchema>;

interface TransactionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultKind: TransactionKind;
  defaultAccountId?: string;
  accounts: AccountDto[];
  categories: CategoryDto[];
  onSaved?: (transaction: TransactionDto) => void;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildDefaultValues(
  kind: TransactionKind,
  accounts: AccountDto[],
  categories: CategoryDto[],
  preferredAccountId?: string,
): TransactionFormValues {
  const activeAccounts = accounts.filter((item) => item.status === "ACTIVE");
  const hasPreferredAccount =
    Boolean(preferredAccountId) &&
    accounts.some((item) => item.id === preferredAccountId);
  const defaultAccountId = hasPreferredAccount
    ? preferredAccountId!
    : (activeAccounts[0]?.id ?? accounts[0]?.id ?? "");
  const defaultDestinationAccountId =
    kind === "TRANSFER"
      ? (activeAccounts.find((item) => item.id !== defaultAccountId)?.id ??
        accounts.find((item) => item.id !== defaultAccountId)?.id ??
        "")
      : "";
  const activeCategories = categories.filter((item) => item.status === "ACTIVE");
  const transferCategoryId = findDefaultTransferCategoryId(categories);
  const defaultCategoryId =
    kind === "TRANSFER" && transferCategoryId
      ? transferCategoryId
      : (activeCategories[0]?.id ?? "NONE");

  return {
    kind,
    description: "",
    amountText: "",
    occurredAt: getTodayIsoDate(),
    accountId: defaultAccountId,
    destinationAccountId: defaultDestinationAccountId,
    categoryId: defaultCategoryId,
    status: "CONFIRMED",
    notes: "",
  };
}

export function TransactionFormDialog({
  open,
  onOpenChange,
  defaultKind,
  defaultAccountId,
  accounts,
  categories,
  onSaved,
}: TransactionFormDialogProps) {
  const descriptionId = useId();
  const descriptionErrorId = useId();
  const amountId = useId();
  const amountErrorId = useId();
  const dateId = useId();
  const dateErrorId = useId();
  const notesId = useId();
  const notesErrorId = useId();

  const activeAccounts = useMemo(
    () => accounts.filter((item) => item.status === "ACTIVE"),
    [accounts],
  );
  const selectableAccounts = activeAccounts.length > 0 ? activeAccounts : accounts;

  const activeCategories = useMemo(
    () => categories.filter((item) => item.status === "ACTIVE"),
    [categories],
  );
  const selectableCategories =
    activeCategories.length > 0 ? activeCategories : categories;

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: buildDefaultValues(
      defaultKind,
      selectableAccounts,
      selectableCategories,
      defaultAccountId,
    ),
  });

  useEffect(() => {
    if (open) {
      reset(
        buildDefaultValues(
          defaultKind,
          selectableAccounts,
          selectableCategories,
          defaultAccountId,
        ),
      );
    }
  }, [
    open,
    defaultKind,
    defaultAccountId,
    selectableAccounts,
    selectableCategories,
    reset,
  ]);

  const selectedKind = useWatch({ control, name: "kind" }) ?? defaultKind;
  const selectedAccountId = useWatch({ control, name: "accountId" }) ?? "";
  const selectedDestinationAccountId =
    useWatch({ control, name: "destinationAccountId" }) ?? "";
  const selectedCategoryId = useWatch({ control, name: "categoryId" }) ?? "NONE";
  const selectedStatus = useWatch({ control, name: "status" }) ?? "CONFIRMED";

  const selectableDestinationAccounts = useMemo(
    () =>
      selectableAccounts.filter((account) => account.id !== selectedAccountId),
    [selectableAccounts, selectedAccountId],
  );

  const accountItemsRecord = useMemo(
    () =>
      Object.fromEntries(
        selectableAccounts.map((account) => [account.id, account.name]),
      ),
    [selectableAccounts],
  );

  const destinationAccountItemsRecord = useMemo(
    () =>
      Object.fromEntries(
        selectableDestinationAccounts.map((account) => [
          account.id,
          account.name,
        ]),
      ),
    [selectableDestinationAccounts],
  );

  const categoryItemsRecord = useMemo(
    () => ({
      NONE: "Sem categoria",
      ...Object.fromEntries(
        selectableCategories.map((category) => [category.id, category.name]),
      ),
    }),
    [selectableCategories],
  );

  const statusItemsRecord = useMemo(
    () => ({
      CONFIRMED: TRANSACTION_STATUS_META.CONFIRMED.label,
      PENDING: TRANSACTION_STATUS_META.PENDING.label,
    }),
    [],
  );

  const transferCategoryId = useMemo(
    () => findDefaultTransferCategoryId(categories),
    [categories],
  );

  const handleKindChange = (nextKind: TransactionKind) => {
    setValue("kind", nextKind, { shouldValidate: true });
    if (nextKind === "TRANSFER") {
      if (
        !selectedDestinationAccountId ||
        selectedDestinationAccountId === selectedAccountId
      ) {
        const nextDestination =
          selectableAccounts.find((item) => item.id !== selectedAccountId)?.id ??
          "";
        setValue("destinationAccountId", nextDestination, {
          shouldValidate: true,
        });
      }
      if (transferCategoryId) {
        setValue("categoryId", transferCategoryId, { shouldValidate: true });
      }
      return;
    }

    setValue("destinationAccountId", "", { shouldValidate: false });
    if (transferCategoryId && selectedCategoryId === transferCategoryId) {
      const fallbackCategoryId =
        selectableCategories.find((item) => item.id !== transferCategoryId)
          ?.id ?? "NONE";
      setValue("categoryId", fallbackCategoryId, { shouldValidate: true });
    }
  };

  const onSubmit = async (values: TransactionFormValues) => {
    const amount = parsePositiveCurrencyInput(values.amountText);
    try {
      const created = await transactionsService.createTransaction({
        accountId: values.accountId,
        destinationAccountId:
          values.kind === "TRANSFER" ? values.destinationAccountId : undefined,
        categoryId:
          values.categoryId && values.categoryId !== "NONE"
            ? values.categoryId
            : null,
        description: values.description.trim(),
        amount,
        type: values.kind,
        status: values.status,
        transactionDate: values.occurredAt,
        notes: values.notes.trim() || null,
      });

      toast.success(
        values.kind === "TRANSFER"
          ? "Transferência lançada com sucesso."
          : values.kind === "INCOME"
            ? "Receita lançada com sucesso."
            : "Despesa lançada com sucesso.",
      );
      onSaved?.(created);
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setError("description", { message: error.message });
        toast.error(error.message);
        return;
      }
      toast.error("Não foi possível registrar a transação.");
    }
  };

  const isIncome = selectedKind === "INCOME";
  const isTransfer = selectedKind === "TRANSFER";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isTransfer
              ? "Nova transferência"
              : isIncome
                ? "Lançar receita"
                : "Lançar despesa"}
          </DialogTitle>
          <DialogDescription>
            {isTransfer
              ? "Movimente valores entre duas contas financeiras com lançamento confirmado ou agendado."
              : isIncome
                ? "Registre uma entrada financeira com status confirmado ou pendente."
                : "Registre uma saída financeira vinculada a uma conta e categoria."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="min-w-0 space-y-4">
          {/* Seletor de tipo de movimentação */}
          <div
            role="group"
            aria-label="Tipo de transação"
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-muted/50 p-1 sm:gap-2"
          >
            <button
              type="button"
              onClick={() => handleKindChange("INCOME")}
              aria-pressed={isIncome}
              className={cn(
                "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors sm:px-3 sm:text-sm",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isIncome
                  ? "bg-emerald-600 text-white shadow-xs dark:bg-emerald-500"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
              <span>Receita</span>
            </button>

            <button
              type="button"
              onClick={() => handleKindChange("EXPENSE")}
              aria-pressed={selectedKind === "EXPENSE"}
              className={cn(
                "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors sm:px-3 sm:text-sm",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                selectedKind === "EXPENSE"
                  ? "bg-rose-600 text-white shadow-xs dark:bg-rose-500"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ArrowDownLeft className="size-4 shrink-0" aria-hidden="true" />
              <span>Despesa</span>
            </button>

            <button
              type="button"
              onClick={() => handleKindChange("TRANSFER")}
              aria-pressed={isTransfer}
              className={cn(
                "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors sm:px-3 sm:text-sm",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isTransfer
                  ? "bg-[#015363] text-white shadow-xs dark:bg-[#00C7C4] dark:text-[#07111E]"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ArrowLeftRight className="size-4 shrink-0" aria-hidden="true" />
              <span>Transferência</span>
            </button>
          </div>

          {/* Descrição */}
          <div className="space-y-1.5">
            <Label htmlFor={descriptionId}>Descrição</Label>
            <Input
              id={descriptionId}
              placeholder={
                isTransfer
                  ? "Ex.: Reserva mensal, Aplicação CDB, Pix..."
                  : isIncome
                    ? "Ex.: Salário mensal, Freela redesign..."
                    : "Ex.: Supermercado, Aluguel, Assinatura..."
              }
              aria-invalid={Boolean(errors.description)}
              aria-describedby={
                errors.description ? descriptionErrorId : undefined
              }
              {...register("description")}
            />
            {errors.description ? (
              <p id={descriptionErrorId} className="text-xs text-destructive">
                {errors.description.message}
              </p>
            ) : null}
          </div>

          {/* Valor e Data */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={amountId}>Valor</Label>
              <Controller
                control={control}
                name="amountText"
                render={({ field: { onChange, onBlur, value, name, ref } }) => (
                  <CurrencyInput
                    id={amountId}
                    name={name}
                    ref={ref}
                    value={value ?? ""}
                    onValueChange={onChange}
                    onBlur={onBlur}
                    allowEmpty
                    placeholder="0,00"
                    aria-invalid={Boolean(errors.amountText)}
                    aria-describedby={
                      errors.amountText ? amountErrorId : undefined
                    }
                  />
                )}
              />
              {errors.amountText ? (
                <p id={amountErrorId} className="text-xs text-destructive">
                  {errors.amountText.message}
                </p>
              ) : null}
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={dateId}>Data</Label>
              <Input
                id={dateId}
                type="date"
                aria-invalid={Boolean(errors.occurredAt)}
                aria-describedby={errors.occurredAt ? dateErrorId : undefined}
                {...register("occurredAt")}
              />
              {errors.occurredAt ? (
                <p id={dateErrorId} className="text-xs text-destructive">
                  {errors.occurredAt.message}
                </p>
              ) : null}
            </div>
          </div>

          {/* Conta(s) e Categoria */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{isTransfer ? "Conta de origem" : "Conta"}</Label>
              <Select
                value={selectedAccountId}
                items={accountItemsRecord}
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setValue("accountId", value, { shouldValidate: true });
                    if (isTransfer && value === selectedDestinationAccountId) {
                      const nextDestination =
                        selectableAccounts.find((item) => item.id !== value)
                          ?.id ?? "";
                      setValue("destinationAccountId", nextDestination, {
                        shouldValidate: true,
                      });
                    }
                  }
                }}
              >
                <SelectTrigger
                  aria-label={
                    isTransfer
                      ? "Selecionar conta de origem"
                      : "Selecionar conta"
                  }
                >
                  <SelectValue placeholder="Selecione uma conta" />
                </SelectTrigger>
                <SelectContent>
                  {selectableAccounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.accountId ? (
                <p className="text-xs text-destructive">
                  {errors.accountId.message}
                </p>
              ) : null}
            </div>

            {isTransfer ? (
              <div className="space-y-1.5">
                <Label>Conta de destino</Label>
                <Select
                  value={selectedDestinationAccountId}
                  items={destinationAccountItemsRecord}
                  onValueChange={(value) => {
                    if (typeof value === "string") {
                      setValue("destinationAccountId", value, {
                        shouldValidate: true,
                      });
                    }
                  }}
                >
                  <SelectTrigger aria-label="Selecionar conta de destino">
                    <SelectValue placeholder="Selecione a conta de destino" />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableDestinationAccounts.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.destinationAccountId ? (
                  <p className="text-xs text-destructive">
                    {errors.destinationAccountId.message}
                  </p>
                ) : selectableDestinationAccounts.length === 0 ? (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    Cadastre ao menos outra conta ativa para transferir.
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label>Categoria</Label>
              <Select
                value={selectedCategoryId}
                items={categoryItemsRecord}
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setValue("categoryId", value, { shouldValidate: true });
                  }
                }}
              >
                <SelectTrigger aria-label="Selecionar categoria">
                  <SelectValue placeholder="Selecione uma categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Sem categoria</SelectItem>
                  {selectableCategories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.categoryId ? (
                <p className="text-xs text-destructive">
                  {errors.categoryId.message}
                </p>
              ) : null}
            </div>

            {/* Status */}
            <div className={cn("space-y-1.5", !isTransfer && "sm:col-span-2")}>
              <Label>Status</Label>
              <Select
                value={selectedStatus}
                items={statusItemsRecord}
                onValueChange={(value) => {
                  if (value === "CONFIRMED" || value === "PENDING") {
                    setValue("status", value, { shouldValidate: true });
                  }
                }}
              >
                <SelectTrigger aria-label="Selecionar status">
                  <SelectValue placeholder="Selecione o status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CONFIRMED">Confirmada</SelectItem>
                  <SelectItem value="PENDING">Pendente</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Observação (notes) */}
          <div className="space-y-1.5">
            <Label htmlFor={notesId}>Observação (notes)</Label>
            <textarea
              id={notesId}
              rows={3}
              placeholder="Detalhes opcionais sobre este lançamento..."
              aria-invalid={Boolean(errors.notes)}
              aria-describedby={errors.notes ? notesErrorId : undefined}
              className={cn(
                "flex w-full min-w-0 resize-none rounded-xl border border-input bg-background px-3.5 py-2.5 text-base text-foreground shadow-xs transition-[color,box-shadow,border-color] outline-none md:text-sm",
                "placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground",
                "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40",
                "aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/25",
              )}
              {...register("notes")}
            />
            {errors.notes ? (
              <p id={notesErrorId} className="text-xs text-destructive">
                {errors.notes.message}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              loading={isSubmitting}
              loadingText="Salvando..."
            >
              {isTransfer
                ? "Salvar transferência"
                : isIncome
                  ? "Salvar receita"
                  : "Salvar despesa"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
