"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Info } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import toast from "react-hot-toast";
import { z } from "zod";

import {
  extractCivilDateDay,
  FREQUENCY_UNIT_OPTIONS,
  isValidCivilDate,
  RECURRENCE_PRESETS,
  resolvePresetKey,
  type RecurrencePresetKey,
} from "@/components/recurring-transactions/recurring-catalog";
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
import {
  formatNumberToCurrencyInput,
  parseCurrencyInput,
} from "@/lib/currency-input";
import { cn } from "@/lib/utils";
import type { AccountDto } from "@/services/accounts.service";
import { ApiClientError } from "@/services/api-client";
import type { CategoryDto } from "@/services/categories.service";
import {
  recurringTransactionsService,
  type RecurringFrequency,
  type RecurringTransactionDto,
  type RecurringTransactionType,
} from "@/services/recurring-transactions.service";

const MAX_RECURRING_AMOUNT = 999_999_999_999.99;

export function parsePositiveCurrencyInput(raw: string): number {
  return parseCurrencyInput(raw);
}

function formatAmountForInput(amount: number): string {
  return formatNumberToCurrencyInput(amount);
}

function getTodayCivilDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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

export const recurringFormSchema = z
  .object({
    type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]),
    name: z
      .string()
      .trim()
      .min(2, "Informe um nome com pelo menos 2 caracteres.")
      .max(80, "O nome deve ter no máximo 80 caracteres."),
    amountText: z
      .string()
      .trim()
      .min(1, "Informe o valor da recorrência.")
      .superRefine((value, ctx) => {
        const parsed = parsePositiveCurrencyInput(value);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Informe um valor maior que zero (ex.: 250,00).",
          });
          return;
        }
        if (parsed > MAX_RECURRING_AMOUNT) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "O valor informado excede o limite máximo permitido.",
          });
          return;
        }
        if (Number(parsed.toFixed(2)) !== parsed) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Informe no máximo 2 casas decimais.",
          });
        }
      }),
    accountId: z.string().trim().min(1, "Selecione uma conta."),
    destinationAccountId: z.string().trim(),
    categoryId: z.string().trim(),
    presetKey: z.enum([
      "WEEKLY_1",
      "WEEKLY_2",
      "MONTHLY_1",
      "MONTHLY_2",
      "MONTHLY_3",
      "MONTHLY_6",
      "YEARLY_1",
      "CUSTOM",
    ]),
    frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]),
    intervalText: z
      .string()
      .trim()
      .refine(
        (value) => {
          if (!/^\d+$/.test(value)) return false;
          const parsed = Number.parseInt(value, 10);
          return parsed >= 1 && parsed <= 365;
        },
        { message: "Informe um intervalo inteiro entre 1 e 365." },
      ),
    startDate: z
      .string()
      .trim()
      .superRefine((value, ctx) => {
        if (!value) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Informe a data de início.",
          });
          return;
        }
        if (!isValidCivilDate(value)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Informe uma data válida.",
          });
        }
      }),
    endDate: z.string().trim(),
    description: z
      .string()
      .trim()
      .max(500, "A descrição deve ter no máximo 500 caracteres."),
  })
  .superRefine((values, ctx) => {
    if (values.type === "TRANSFER") {
      if (!values.destinationAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["destinationAccountId"],
          message: "Selecione a conta de destino.",
        });
      } else if (values.destinationAccountId === values.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["destinationAccountId"],
          message: "A conta de destino deve ser diferente da conta de origem.",
        });
      }
    }

    if (values.endDate) {
      if (!isValidCivilDate(values.endDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endDate"],
          message: "Informe uma data válida.",
        });
        return;
      }
      if (
        isValidCivilDate(values.startDate) &&
        values.endDate < values.startDate
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endDate"],
          message: "A data final deve ser igual ou posterior à data de início.",
        });
      }
    }
  });

type RecurringFormValues = z.infer<typeof recurringFormSchema>;

interface RecurringTransactionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recurringToEdit?: RecurringTransactionDto | null;
  accounts: AccountDto[];
  categories: CategoryDto[];
  onSaved?: (recurring: RecurringTransactionDto) => void;
}

function buildDefaultValues(
  recurring: RecurringTransactionDto | null | undefined,
  selectableAccounts: AccountDto[],
  selectableCategories: CategoryDto[],
): RecurringFormValues {
  if (!recurring) {
    const defaultAccountId = selectableAccounts[0]?.id ?? "";
    const defaultCategoryId = selectableCategories[0]?.id ?? "NONE";

    return {
      type: "EXPENSE",
      name: "",
      amountText: "",
      accountId: defaultAccountId,
      destinationAccountId: "",
      categoryId: defaultCategoryId,
      presetKey: "MONTHLY_1",
      frequency: "MONTHLY",
      intervalText: "1",
      startDate: getTodayCivilDate(),
      endDate: "",
      description: "",
    };
  }

  return {
    type: recurring.type,
    name: recurring.name,
    amountText: formatAmountForInput(recurring.amount),
    accountId: recurring.accountId ?? "",
    destinationAccountId: recurring.destinationAccountId ?? "",
    categoryId: recurring.categoryId ?? "NONE",
    presetKey: resolvePresetKey(recurring.frequency, recurring.interval),
    frequency: recurring.frequency,
    intervalText: String(recurring.interval),
    startDate: recurring.startDate,
    endDate: recurring.endDate ?? "",
    description: recurring.description ?? "",
  };
}

const PRESET_ITEMS: Record<RecurrencePresetKey, string> = {
  WEEKLY_1: "Semanal",
  WEEKLY_2: "Quinzenal",
  MONTHLY_1: "Mensal",
  MONTHLY_2: "Bimestral",
  MONTHLY_3: "Trimestral",
  MONTHLY_6: "Semestral",
  YEARLY_1: "Anual",
  CUSTOM: "Personalizada...",
};

const FREQUENCY_UNIT_ITEMS: Record<RecurringFrequency, string> = {
  DAILY: "dias",
  WEEKLY: "semanas",
  MONTHLY: "meses",
  YEARLY: "anos",
};

export function RecurringTransactionFormDialog({
  open,
  onOpenChange,
  recurringToEdit = null,
  accounts,
  categories,
  onSaved,
}: RecurringTransactionFormDialogProps) {
  const isEditing = Boolean(recurringToEdit);
  const nameId = useId();
  const nameErrorId = useId();
  const amountId = useId();
  const amountErrorId = useId();
  const intervalId = useId();
  const intervalErrorId = useId();
  const startDateId = useId();
  const startDateErrorId = useId();
  const endDateId = useId();
  const endDateErrorId = useId();
  const descriptionId = useId();
  const descriptionErrorId = useId();

  const activeAccounts = useMemo(
    () => accounts.filter((item) => item.status === "ACTIVE"),
    [accounts],
  );

  const selectableAccounts = useMemo(() => {
    const extras: AccountDto[] = [];
    for (const extraId of [
      recurringToEdit?.accountId,
      recurringToEdit?.destinationAccountId,
    ]) {
      if (extraId && !activeAccounts.some((item) => item.id === extraId)) {
        const current = accounts.find((item) => item.id === extraId);
        if (current && !extras.some((item) => item.id === current.id)) {
          extras.push(current);
        }
      }
    }
    return [...extras, ...activeAccounts];
  }, [accounts, activeAccounts, recurringToEdit]);

  const activeCategories = useMemo(
    () => categories.filter((item) => item.status === "ACTIVE"),
    [categories],
  );

  const selectableCategories = useMemo(() => {
    if (
      recurringToEdit?.categoryId &&
      !activeCategories.some((item) => item.id === recurringToEdit.categoryId)
    ) {
      const current = categories.find(
        (item) => item.id === recurringToEdit.categoryId,
      );
      return current ? [current, ...activeCategories] : activeCategories;
    }
    return activeCategories;
  }, [categories, activeCategories, recurringToEdit]);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    setError,
    clearErrors,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RecurringFormValues>({
    resolver: zodResolver(recurringFormSchema),
    defaultValues: buildDefaultValues(
      recurringToEdit,
      selectableAccounts,
      selectableCategories,
    ),
  });

  const initializedSessionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedSessionRef.current = null;
      return;
    }

    const sessionKey = recurringToEdit?.id ?? "__create__";
    if (initializedSessionRef.current !== sessionKey) {
      initializedSessionRef.current = sessionKey;
      reset(
        buildDefaultValues(
          recurringToEdit,
          selectableAccounts,
          selectableCategories,
        ),
      );
    }
  }, [open, recurringToEdit, selectableAccounts, selectableCategories, reset]);

  // Se o modal abrir antes das contas/categorias terminarem de carregar,
  // preenche apenas a conta padrão vazia sem apagar os demais campos digitados.
  useEffect(() => {
    if (!open || isEditing) return;
    if (!getValues("accountId") && selectableAccounts.length > 0) {
      setValue("accountId", selectableAccounts[0].id, { shouldValidate: false });
    }
  }, [open, isEditing, selectableAccounts, getValues, setValue]);

  const selectedType = useWatch({ control, name: "type" }) ?? "EXPENSE";
  const selectedAccountId = useWatch({ control, name: "accountId" }) ?? "";
  const selectedDestinationAccountId =
    useWatch({ control, name: "destinationAccountId" }) ?? "";
  const selectedCategoryId = useWatch({ control, name: "categoryId" }) ?? "NONE";
  const selectedPresetKey =
    useWatch({ control, name: "presetKey" }) ?? "MONTHLY_1";
  const selectedFrequency =
    useWatch({ control, name: "frequency" }) ?? "MONTHLY";
  const selectedStartDate = useWatch({ control, name: "startDate" }) ?? "";

  const selectableDestinationAccounts = useMemo(
    () =>
      selectableAccounts.filter((account) => account.id !== selectedAccountId),
    [selectableAccounts, selectedAccountId],
  );

  const accountItemsRecord = useMemo(
    () =>
      Object.fromEntries(
        selectableAccounts.map((account) => [
          account.id,
          account.status === "INACTIVE"
            ? `${account.name} (Inativa)`
            : account.name,
        ]),
      ),
    [selectableAccounts],
  );

  const destinationAccountItemsRecord = useMemo(
    () =>
      Object.fromEntries(
        selectableDestinationAccounts.map((account) => [
          account.id,
          account.status === "INACTIVE"
            ? `${account.name} (Inativa)`
            : account.name,
        ]),
      ),
    [selectableDestinationAccounts],
  );

  const transferCategoryId = useMemo(
    () => findDefaultTransferCategoryId(categories),
    [categories],
  );

  const categoryItemsRecord = useMemo(
    () => ({
      NONE: "Sem categoria",
      ...Object.fromEntries(
        selectableCategories.map((category) => [
          category.id,
          category.status === "INACTIVE"
            ? `${category.name} (Inativa)`
            : category.name,
        ]),
      ),
    }),
    [selectableCategories],
  );

  const startDateDay = extractCivilDateDay(selectedStartDate);
  const showShortMonthTip =
    selectedFrequency === "MONTHLY" &&
    startDateDay !== null &&
    startDateDay >= 29;

  const isIncome = selectedType === "INCOME";
  const isTransfer = selectedType === "TRANSFER";

  const handleTypeChange = (nextType: RecurringTransactionType) => {
    setValue("type", nextType, { shouldValidate: true });
    if (nextType === "TRANSFER") {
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
      if (!isEditing && transferCategoryId) {
        setValue("categoryId", transferCategoryId, { shouldValidate: true });
      }
      return;
    }

    setValue("destinationAccountId", "", { shouldValidate: false });
    if (
      !isEditing &&
      transferCategoryId &&
      selectedCategoryId === transferCategoryId
    ) {
      const fallbackCategoryId =
        selectableCategories.find((item) => item.id !== transferCategoryId)
          ?.id ?? "NONE";
      setValue("categoryId", fallbackCategoryId, { shouldValidate: true });
    }
  };

  const handlePresetChange = (nextPreset: RecurrencePresetKey) => {
    setValue("presetKey", nextPreset, { shouldValidate: true });
    if (nextPreset === "CUSTOM") {
      return;
    }
    const matched = RECURRENCE_PRESETS.find((item) => item.key === nextPreset);
    if (matched) {
      setValue("frequency", matched.frequency, { shouldValidate: true });
      setValue("intervalText", String(matched.interval), {
        shouldValidate: true,
      });
    }
  };

  const onSubmit = async (values: RecurringFormValues) => {
    clearErrors("root");
    const amount = parsePositiveCurrencyInput(values.amountText);
    const interval = Number.parseInt(values.intervalText, 10);
    const categoryId =
      values.categoryId && values.categoryId !== "NONE"
        ? values.categoryId
        : null;
    const description = values.description.trim() || null;
    const endDate = values.endDate.trim() || null;
    const destinationAccountId =
      values.type === "TRANSFER" ? values.destinationAccountId : null;

    try {
      const saved =
        isEditing && recurringToEdit
          ? await recurringTransactionsService.update(recurringToEdit.id, {
              accountId: values.accountId,
              destinationAccountId,
              categoryId,
              name: values.name.trim(),
              description,
              amount,
              type: values.type,
              frequency: values.frequency,
              interval,
              startDate: values.startDate,
              endDate,
            })
          : await recurringTransactionsService.create({
              accountId: values.accountId,
              destinationAccountId:
                values.type === "TRANSFER" ? values.destinationAccountId : undefined,
              categoryId,
              name: values.name.trim(),
              description,
              amount,
              type: values.type,
              frequency: values.frequency,
              interval,
              startDate: values.startDate,
              endDate,
            });

      toast.success(
        isEditing
          ? "Recorrência atualizada com sucesso."
          : "Recorrência criada com sucesso.",
      );
      onSaved?.(saved);
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setError("root", { message: error.message });
        toast.error(error.message);
        return;
      }
      toast.error("Não foi possível salvar a recorrência.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Editar recorrência" : "Nova recorrência"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Atualize os dados da regra recorrente. Alterações valem para os próximos lançamentos."
              : "Configure uma receita, despesa ou transferência periódica para acompanhar seus vencimentos."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="min-w-0 space-y-4">
          {errors.root?.message ? (
            <p
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {errors.root.message}
            </p>
          ) : null}

          {/* 1. Tipo (Receita / Despesa / Transferência) */}
          <div
            role="group"
            aria-label="Tipo de recorrência"
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-muted/50 p-1 sm:gap-2"
          >
            <button
              type="button"
              onClick={() => handleTypeChange("INCOME")}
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
              onClick={() => handleTypeChange("EXPENSE")}
              aria-pressed={selectedType === "EXPENSE"}
              className={cn(
                "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors sm:px-3 sm:text-sm",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                selectedType === "EXPENSE"
                  ? "bg-rose-600 text-white shadow-xs dark:bg-rose-500"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ArrowDownLeft className="size-4 shrink-0" aria-hidden="true" />
              <span>Despesa</span>
            </button>

            <button
              type="button"
              onClick={() => handleTypeChange("TRANSFER")}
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

          {/* 2. Nome e Valor */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={nameId}>Nome</Label>
              <Input
                id={nameId}
                placeholder={
                  isTransfer
                    ? "Ex.: Reserva mensal, Aplicação CDB..."
                    : "Ex.: Salário mensal, Aluguel, Academia..."
                }
                className="text-base md:text-[15px]"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? nameErrorId : undefined}
                {...register("name")}
              />
              {errors.name ? (
                <p id={nameErrorId} className="text-xs text-destructive">
                  {errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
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
          </div>

          {/* 3. Conta(s) e Categoria */}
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
                      {account.status === "INACTIVE"
                        ? `${account.name} (Inativa)`
                        : account.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.accountId ? (
                <p className="text-xs text-destructive">
                  {errors.accountId.message}
                </p>
              ) : !isEditing && selectableAccounts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Cadastre ou ative uma conta financeira antes de criar uma
                  recorrência.
                </p>
              ) : isEditing && recurringToEdit?.accountId === null ? (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  A conta anterior foi removida. Selecione uma conta ativa para
                  salvar ou reativar.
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
                        {account.status === "INACTIVE"
                          ? `${account.name} (Inativa)`
                          : account.name}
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
                    Cadastre ou ative ao menos outra conta para transferir.
                  </p>
                ) : isEditing &&
                  recurringToEdit?.type === "TRANSFER" &&
                  recurringToEdit?.destinationAccountId === null ? (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    A conta de destino anterior foi removida. Selecione uma
                    conta ativa.
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className={cn("space-y-1.5", isTransfer && "sm:col-span-2")}>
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
                      {category.status === "INACTIVE"
                        ? `${category.name} (Inativa)`
                        : category.name}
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
          </div>

          {/* 4. Periodicidade (Presets + Personalizada inline) */}
          <div className="space-y-2.5">
            <div className="space-y-1.5">
              <Label>Periodicidade</Label>
              <Select
                value={selectedPresetKey}
                items={PRESET_ITEMS}
                onValueChange={(value) => {
                  if (typeof value === "string" && value in PRESET_ITEMS) {
                    handlePresetChange(value as RecurrencePresetKey);
                  }
                }}
              >
                <SelectTrigger aria-label="Selecionar periodicidade">
                  <SelectValue placeholder="Selecione a periodicidade" />
                </SelectTrigger>
                <SelectContent>
                  {RECURRENCE_PRESETS.map((preset) => (
                    <SelectItem key={preset.key} value={preset.key}>
                      {preset.label}
                    </SelectItem>
                  ))}
                  <SelectItem value="CUSTOM">Personalizada...</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {selectedPresetKey === "CUSTOM" ? (
              <div className="space-y-1.5 rounded-xl border border-border/80 bg-muted/35 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Label
                    htmlFor={intervalId}
                    className="shrink-0 text-xs text-muted-foreground"
                  >
                    A cada
                  </Label>
                  <Input
                    id={intervalId}
                    type="number"
                    min={1}
                    max={365}
                    inputMode="numeric"
                    className="w-20 text-base md:text-[15px]"
                    aria-label="Intervalo personalizado"
                    aria-invalid={Boolean(errors.intervalText)}
                    aria-describedby={
                      errors.intervalText ? intervalErrorId : undefined
                    }
                    {...register("intervalText")}
                  />
                  <div className="min-w-[120px] flex-1">
                    <Select
                      value={selectedFrequency}
                      items={FREQUENCY_UNIT_ITEMS}
                      onValueChange={(value) => {
                        if (
                          value === "DAILY" ||
                          value === "WEEKLY" ||
                          value === "MONTHLY" ||
                          value === "YEARLY"
                        ) {
                          setValue("frequency", value, {
                            shouldValidate: true,
                          });
                        }
                      }}
                    >
                      <SelectTrigger aria-label="Unidade da periodicidade">
                        <SelectValue placeholder="Unidade" />
                      </SelectTrigger>
                      <SelectContent>
                        {FREQUENCY_UNIT_OPTIONS.map((unit) => (
                          <SelectItem key={unit.value} value={unit.value}>
                            {unit.plural}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {errors.intervalText ? (
                  <p id={intervalErrorId} className="text-xs text-destructive">
                    {errors.intervalText.message}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* 5. Datas (Início e Fim opcional) */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor={startDateId}>Data de início</Label>
                <Input
                  id={startDateId}
                  type="date"
                  className="text-base md:text-[15px]"
                  aria-invalid={Boolean(errors.startDate)}
                  aria-describedby={
                    errors.startDate ? startDateErrorId : undefined
                  }
                  {...register("startDate")}
                />
                {errors.startDate ? (
                  <p id={startDateErrorId} className="text-xs text-destructive">
                    {errors.startDate.message}
                  </p>
                ) : null}
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor={endDateId}>Data final (opcional)</Label>
                <Input
                  id={endDateId}
                  type="date"
                  className="text-base md:text-[15px]"
                  aria-invalid={Boolean(errors.endDate)}
                  aria-describedby={errors.endDate ? endDateErrorId : undefined}
                  {...register("endDate")}
                />
                {errors.endDate ? (
                  <p id={endDateErrorId} className="text-xs text-destructive">
                    {errors.endDate.message}
                  </p>
                ) : null}
              </div>
            </div>

            {showShortMonthTip ? (
              <p className="flex items-start gap-1.5 rounded-xl border border-border/80 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <Info
                  className="mt-0.5 size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  Em meses mais curtos, o vencimento ajusta para o último dia do
                  mês.
                </span>
              </p>
            ) : null}
          </div>

          {/* 6. Descrição opcional */}
          <div className="space-y-1.5">
            <Label htmlFor={descriptionId}>Descrição (opcional)</Label>
            <textarea
              id={descriptionId}
              rows={3}
              placeholder="Detalhes opcionais da cobrança ou receita..."
              aria-invalid={Boolean(errors.description)}
              aria-describedby={
                errors.description ? descriptionErrorId : undefined
              }
              className={cn(
                "flex w-full min-w-0 resize-none rounded-xl border border-input bg-background px-3.5 py-2.5 text-base text-foreground shadow-xs transition-[color,box-shadow,border-color] outline-none md:text-[15px]",
                "placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground",
                "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40",
                "aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/25",
              )}
              {...register("description")}
            />
            {errors.description ? (
              <p id={descriptionErrorId} className="text-xs text-destructive">
                {errors.description.message}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              loading={isSubmitting}
              loadingText={isEditing ? "Salvando..." : "Criando..."}
              disabled={
                !isEditing &&
                (selectableAccounts.length === 0 ||
                  (isTransfer && selectableDestinationAccounts.length === 0))
              }
              className="w-full sm:w-auto"
            >
              {isEditing ? "Salvar alterações" : "Criar recorrência"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
