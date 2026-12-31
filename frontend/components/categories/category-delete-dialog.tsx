"use client";

import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiClientError } from "@/services/api-client";
import {
  categoriesService,
  type CategoryDeletionImpactDto,
  type CategoryDto,
} from "@/services/categories.service";

interface CategoryDeleteDialogProps {
  category: CategoryDto | null;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}

interface ImpactFetchState {
  categoryId: string;
  data: CategoryDeletionImpactDto | null;
  error: string | null;
}

export function CategoryDeleteDialog({
  category,
  onOpenChange,
  onDeleted,
}: CategoryDeleteDialogProps) {
  const [impactState, setImpactState] = useState<ImpactFetchState | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const open = Boolean(category);

  useEffect(() => {
    if (!category) return;

    let active = true;
    const targetCategoryId = category.id;

    categoriesService
      .getCategoryDeletionImpact(targetCategoryId)
      .then((data) => {
        if (!active) return;
        setImpactState({ categoryId: targetCategoryId, data, error: null });
      })
      .catch((error) => {
        if (!active) return;
        setImpactState({
          categoryId: targetCategoryId,
          data: null,
          error:
            error instanceof ApiClientError
              ? error.message
              : "Não foi possível verificar os vínculos desta categoria.",
        });
      });

    return () => {
      active = false;
    };
  }, [category]);

  const isCurrentImpact = Boolean(
    category && impactState?.categoryId === category.id,
  );
  const isLoadingImpact = Boolean(category) && !isCurrentImpact;
  const impact = isCurrentImpact ? (impactState?.data ?? null) : null;
  const impactError = isCurrentImpact ? (impactState?.error ?? null) : null;

  const handleConfirm = async () => {
    if (!category || isDeleting || (impact && !impact.canDelete)) return;
    setIsDeleting(true);
    try {
      await categoriesService.deleteCategory(category.id);
      toast.success(`Categoria "${category.name}" excluída.`);
      onDeleted();
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível excluir a categoria.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const canConfirmDelete =
    !isLoadingImpact && !isDeleting && Boolean(impact?.canDelete);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isDeleting) {
          onOpenChange(false);
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Excluir categoria?</DialogTitle>
          <DialogDescription>
            Você está prestes a excluir permanentemente a categoria{" "}
            <strong>{category?.name ?? ""}</strong>.
          </DialogDescription>
        </DialogHeader>

        {isLoadingImpact ? (
          <p className="rounded-xl border border-border bg-muted/40 px-3.5 py-3 text-xs text-muted-foreground">
            Verificando vínculos da categoria...
          </p>
        ) : impactError ? (
          <p
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-xs text-destructive"
          >
            {impactError}
          </p>
        ) : impact && !impact.canDelete ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Exclusão bloqueada</p>
              <p>
                Esta categoria possui{" "}
                <strong>
                  {impact.linkedTransactionsCount}{" "}
                  {impact.linkedTransactionsCount === 1
                    ? "transação vinculada"
                    : "transações vinculadas"}
                </strong>{" "}
                e não pode ser excluída. Desative-a para preservá-la no
                histórico.
              </p>
            </div>
          </div>
        ) : impact ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-semibold">Efeitos desta exclusão:</p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  {impact.linkedBudgetsCount > 0 ? (
                    <>
                      <strong>
                        {impact.linkedBudgetsCount}{" "}
                        {impact.linkedBudgetsCount === 1
                          ? "orçamento vinculado"
                          : "orçamentos vinculados"}
                      </strong>{" "}
                      a esta categoria{" "}
                      {impact.linkedBudgetsCount === 1
                        ? "será excluído permanentemente."
                        : "serão excluídos permanentemente."}
                    </>
                  ) : (
                    "Nenhum orçamento vinculado será removido."
                  )}
                </li>
                <li>
                  {impact.linkedActiveRecurringCount > 0 ? (
                    <>
                      <strong>
                        {impact.linkedActiveRecurringCount}{" "}
                        {impact.linkedActiveRecurringCount === 1
                          ? "recorrência ativa vinculada"
                          : "recorrências ativas vinculadas"}
                      </strong>{" "}
                      {impact.linkedActiveRecurringCount === 1
                        ? "será desativada e ficará sem categoria."
                        : "serão desativadas e ficarão sem categoria."}
                    </>
                  ) : (
                    "Nenhuma recorrência ativa vinculada será afetada."
                  )}
                </li>
              </ul>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            autoFocus
            disabled={isDeleting}
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto"
          >
            Cancelar
          </Button>
          {!impact || impact.canDelete ? (
            <Button
              type="button"
              variant="destructive"
              loading={isDeleting}
              loadingText="Excluindo..."
              disabled={!canConfirmDelete}
              onClick={handleConfirm}
              className="w-full sm:w-auto"
            >
              Excluir categoria
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
