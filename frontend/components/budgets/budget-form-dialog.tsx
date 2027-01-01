"use client";

import { createElement, useEffect, useId, useMemo, useRef } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Repeat } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import toast from "react-hot-toast";
import { z } from "zod";

import { formatCompetenceLabel } from "@/components/budgets/budget-catalog";
import { resolveCategoryIconByKey } from "@/components/categories/category-catalog";
import { Badge } from "@/components/ui/badge";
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
import { ApiClientError } from "@/services/api-client";
import { budgetsService, type BudgetDto } from "@/services/budgets.service";
import type { CategoryDto } from "@/services/categories.service";

const MAX_BUDGET_LIMIT_AMOUNT = 999_999_999_999.99;
const MAX_BUDGET_NOTES_LENGTH = 300;

export function parseBudgetCurrencyInput(raw: string): number {
  return parseCurrencyInput(raw);
}

const budgetFormSchema = z.object({
  categoryId: z.string().trim().min(1, "Selecione uma categoria."),
  limitAmountText: z
    .string()
    .trim()
    .min(1, "Informe o limite mensal do orçamento.")
    .superRefine((value, ctx) => {
      const parsed = parseBudgetCurrencyInput(value);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Informe um limite maior que zero (ex.: 1.200,00).",
        });
        return;
      }
      if (parsed > MAX_BUDGET_LIMIT_AMOUNT) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "O limite informado excede o valor máximo permitido.",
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
  notes: z
    .string()
    .trim()
    .max(
      MAX_BUDGET_NOTES_LENGTH,
      `A observação deve ter no máximo ${MAX_BUDGET_NOTES_LENGTH} caracteres.`,
    ),
  autoRenew: z.boolean(),
});

type BudgetFormValues = z.infer<typeof budgetFormSchema>;

interface BudgetFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  budgetToEdit?: BudgetDto | null;
  year: number;
  month: number;
  categories: CategoryDto[];
  budgetedCategoryIds: ReadonlySet<string>;
  onSaved?: (budget: BudgetDto) => void;
}

function buildDefaultValues(
  budgetToEdit: BudgetDto | null | undefined,
  availableCategories: CategoryDto[],
): BudgetFormValues {
  if (!budgetToEdit) {
    return {
      categoryId: availableCategories[0]?.id ?? "",
      limitAmountText: "",
      notes: "",
      autoRenew: false,
    };
  }

  return {
    categoryId: budgetToEdit.categoryId,
    limitAmountText: formatNumberToCurrencyInput(budgetToEdit.limitAmount),
    notes: budgetToEdit.notes ?? "",
    autoRenew: budgetToEdit.autoRenew,
  };
}

export function BudgetFormDialog({
  open,
  onOpenChange,
  budgetToEdit = null,
  year,
  month,
  categories,
  budgetedCategoryIds,
  onSaved,
}: BudgetFormDialogProps) {
  const isEditing = Boolean(budgetToEdit);
  const limitId = useId();
  const limitErrorId = useId();
  const notesId = useId();
  const notesErrorId = useId();

  const availableCategories = useMemo(
    () =>
      categories.filter(
        (category) =>
          category.status === "ACTIVE" && !budgetedCategoryIds.has(category.id),
      ),
    [categories, budgetedCategoryIds],
  );

  const categoryItemsRecord = useMemo(
    () =>
      Object.fromEntries(
        availableCategories.map((category) => [category.id, category.name]),
      ),
    [availableCategories],
  );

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
  } = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetFormSchema),
    defaultValues: buildDefaultValues(budgetToEdit, availableCategories),
  });

  const initializedSessionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedSessionRef.current = null;
      return;
    }

    const sessionKey = budgetToEdit?.id ?? `__create__:${year}:${month}`;
    if (initializedSessionRef.current !== sessionKey) {
      initializedSessionRef.current = sessionKey;
      reset(buildDefaultValues(budgetToEdit, availableCategories));
    }
  }, [open, budgetToEdit, year, month, availableCategories, reset]);

  useEffect(() => {
    if (!open || isEditing) return;
    if (!getValues("categoryId") && availableCategories.length > 0) {
      setValue("categoryId", availableCategories[0].id, {
        shouldValidate: false,
      });
    }
  }, [open, isEditing, availableCategories, getValues, setValue]);

  const selectedCategoryId = useWatch({ control, name: "categoryId" }) ?? "";
  const watchedNotes = useWatch({ control, name: "notes" }) ?? "";
  const watchedAutoRenew = useWatch({ control, name: "autoRenew" }) ?? false;
  const displayYear = budgetToEdit?.year ?? year;
  const displayMonth = budgetToEdit?.month ?? month;

  const onSubmit = async (values: BudgetFormValues) => {
    clearErrors("root");
    const limitAmount = parseBudgetCurrencyInput(values.limitAmountText);
    const notes = values.notes.trim() || null;

    try {
      const saved =
        isEditing && budgetToEdit
          ? await budgetsService.update(budgetToEdit.id, {
              limitAmount,
              notes,
              autoRenew: values.autoRenew,
            })
          : await budgetsService.create({
              categoryId: values.categoryId,
              year,
              month,
              limitAmount,
              notes,
              autoRenew: values.autoRenew,
            });

      toast.success(
        isEditing
          ? "Orçamento atualizado com sucesso."
          : "Orçamento criado com sucesso.",
      );
      onSaved?.(saved);
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setError("root", { message: error.message });
        toast.error(error.message);
        return;
      }
      toast.error("Não foi possível salvar o orçamento.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Editar orçamento" : "Novo orçamento"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Ajuste o limite mensal ou a observação deste orçamento. Alertas visuais disparam a partir de 80% de consumo."
              : "Defina um limite mensal de despesas para uma categoria. Alertas visuais disparam a partir de 80%."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {errors.root?.message ? (
            <p
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {errors.root.message}
            </p>
          ) : null}

          {/* Competência */}
          <div className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/35 px-3.5 py-2.5">
            <span className="text-xs font-medium text-muted-foreground">
              Competência
            </span>
            <Badge variant="outline">
              {formatCompetenceLabel(displayYear, displayMonth)}
            </Badge>
          </div>

          {/* Categoria (selecionável na criação, somente leitura na edição) */}
          <div className="space-y-1.5">
            <Label>Categoria</Label>
            {isEditing && budgetToEdit ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5">
                <span
                  className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background"
                  style={{ color: budgetToEdit.category.color ?? "#64748B" }}
                >
                  {createElement(
                    resolveCategoryIconByKey(budgetToEdit.category.icon),
                    {
                      className: "size-3.5",
                      "aria-hidden": true,
                    },
                  )}
                </span>
                <span className="truncate text-sm font-medium text-foreground">
                  {budgetToEdit.category.name}
                </span>
              </div>
            ) : (
              <>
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
                    {availableCategories.map((category) => (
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
                ) : availableCategories.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Todas as categorias ativas já possuem orçamento cadastrado
                    nesta competência.
                  </p>
                ) : null}
              </>
            )}
          </div>

          {/* Limite mensal (máscara PIX direita -> esquerda) */}
          <div className="space-y-1.5">
            <Label htmlFor={limitId}>Limite mensal</Label>
            <Controller
              control={control}
              name="limitAmountText"
              render={({ field: { onChange, onBlur, value, name, ref } }) => (
                <CurrencyInput
                  id={limitId}
                  name={name}
                  ref={ref}
                  value={value ?? ""}
                  onValueChange={onChange}
                  onBlur={onBlur}
                  allowEmpty
                  placeholder="0,00"
                  aria-invalid={Boolean(errors.limitAmountText)}
                  aria-describedby={
                    errors.limitAmountText ? limitErrorId : undefined
                  }
                />
              )}
            />
            {errors.limitAmountText ? (
              <p id={limitErrorId} className="text-xs text-destructive">
                {errors.limitAmountText.message}
              </p>
            ) : null}
          </div>

          {/* Repetição mensal automática */}
          <div className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-border/80 bg-muted/30 px-3.5 py-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background text-[#015363] dark:text-[#00C7C4]">
                <Repeat className="size-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  Repetir todo mês
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Renova automaticamente este limite na virada do mês enquanto a
                  categoria estiver ativa.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={watchedAutoRenew}
              aria-label="Repetir orçamento todo mês"
              disabled={isSubmitting}
              onClick={() =>
                setValue("autoRenew", !watchedAutoRenew, {
                  shouldValidate: true,
                  shouldDirty: true,
                })
              }
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                watchedAutoRenew
                  ? "bg-[#015363] dark:bg-[#00C7C4]"
                  : "bg-muted-foreground/30",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none block size-5 rounded-full bg-white shadow-xs transition-transform dark:bg-[#07111E]",
                  watchedAutoRenew ? "translate-x-5" : "translate-x-0",
                )}
              />
            </button>
          </div>

          {/* Observação opcional */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor={notesId}>Observação (opcional)</Label>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {watchedNotes.length}/{MAX_BUDGET_NOTES_LENGTH}
              </span>
            </div>
            <textarea
              id={notesId}
              rows={3}
              maxLength={MAX_BUDGET_NOTES_LENGTH}
              placeholder="Ex.: Inclui supermercado, padaria e feira..."
              aria-invalid={Boolean(errors.notes)}
              aria-describedby={errors.notes ? notesErrorId : undefined}
              className={cn(
                "flex w-full min-w-0 resize-none rounded-xl border border-input bg-background px-3.5 py-2.5 text-base text-foreground shadow-xs transition-[color,box-shadow,border-color] outline-none md:text-[15px]",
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
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              loading={isSubmitting}
              loadingText={isEditing ? "Salvando..." : "Criando..."}
              disabled={!isEditing && availableCategories.length === 0}
              className="w-full sm:w-auto"
            >
              {isEditing ? "Salvar alterações" : "Criar orçamento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
