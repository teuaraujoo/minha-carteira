"use client";

import { createElement } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { DEFAULT_ACCOUNT_COLOR } from "@/components/accounts/account-catalog";
import {
  CATEGORY_ICON_OPTIONS,
  resolveCategoryIconByKey,
} from "@/components/categories/category-catalog";
import { Button } from "@/components/ui/button";
import { ColorPalettePicker } from "@/components/ui/color-palette-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconPicker } from "@/components/ui/icon-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminDefaultCategoryDto } from "@/services/admin.service";

const defaultCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome da categoria deve ter pelo menos 2 caracteres.")
    .max(60, "O nome da categoria deve ter no máximo 60 caracteres."),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Selecione uma cor válida (#RRGGBB)."),
  icon: z.string().trim().min(1, "Selecione um ícone."),
});

type DefaultCategoryFormValues = z.infer<typeof defaultCategorySchema>;

interface AdminDefaultCategoryDialogProps {
  open: boolean;
  category: AdminDefaultCategoryDto | null;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: {
    name: string;
    color: string;
    icon: string;
  }) => Promise<void>;
}

function AdminDefaultCategoryForm({
  category,
  isPending,
  onClose,
  onSubmit,
}: {
  category: AdminDefaultCategoryDto | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    color: string;
    icon: string;
  }) => Promise<void>;
}) {
  const isEditing = Boolean(category);

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<DefaultCategoryFormValues>({
    resolver: zodResolver(defaultCategorySchema),
    defaultValues: {
      name: category?.name ?? "",
      color: category?.color ?? DEFAULT_ACCOUNT_COLOR,
      icon: category?.icon ?? "tag",
    },
  });

  const watchedName = useWatch({ control, name: "name" });
  const watchedColor = useWatch({ control, name: "color" });
  const watchedIcon = useWatch({ control, name: "icon" });

  const resolvedColor = watchedColor || DEFAULT_ACCOUNT_COLOR;
  const resolvedIcon = resolveCategoryIconByKey(watchedIcon);

  return (
    <form
      onSubmit={handleSubmit(async (values) => {
        await onSubmit({
          name: values.name.trim(),
          color: values.color,
          icon: values.icon,
        });
      })}
      className="flex min-h-0 flex-1 flex-col"
      noValidate
    >
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-2">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 p-3.5">
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
            style={{ backgroundColor: resolvedColor }}
          >
            {createElement(resolvedIcon, {
              className: "size-5",
              "aria-hidden": true,
            })}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {watchedName?.trim() || "Pré-visualização da categoria"}
            </p>
            <p className="text-xs text-muted-foreground">
              {isEditing
                ? "Alteração aplicada globalmente como padrão"
                : "Sugerida automaticamente para novas contas"}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="admin-category-name">Nome da categoria</Label>
          <Input
            id="admin-category-name"
            {...register("name")}
            disabled={isPending}
            maxLength={60}
            aria-invalid={Boolean(errors.name)}
            placeholder="Ex.: Alimentação, Moradia, Transporte"
          />
          {errors.name ? (
            <p className="text-xs text-destructive" role="alert">
              {errors.name.message}
            </p>
          ) : null}
        </div>

        <ColorPalettePicker
          label="Cor da categoria"
          value={resolvedColor}
          onChange={(hex) => setValue("color", hex, { shouldValidate: true })}
        />

        <div className="space-y-2">
          <Label>Ícone da categoria (49 opções)</Label>
          <IconPicker
            label="Selecionar ícone da categoria padrão"
            options={CATEGORY_ICON_OPTIONS}
            value={watchedIcon || "tag"}
            disabled={isPending}
            onChange={(key) => setValue("icon", key, { shouldValidate: true })}
          />
        </div>
      </div>

      <DialogFooter className="sticky bottom-0 mt-2 border-t border-border bg-card px-6 py-4">
        <Button
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={onClose}
          className="cursor-pointer"
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={isPending} className="cursor-pointer">
          {isPending
            ? "Salvando..."
            : isEditing
              ? "Salvar alterações"
              : "Criar categoria"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AdminDefaultCategoryDialog({
  open,
  category,
  isPending,
  onOpenChange,
  onSubmit,
}: AdminDefaultCategoryDialogProps) {
  const isEditing = Boolean(category);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="px-6 pt-6 pb-2">
          <DialogTitle>
            {isEditing
              ? "Editar Categoria Padrão"
              : "Nova Categoria Padrão"}
          </DialogTitle>
          <DialogDescription>
            Defina nome, cor e ícone padronizados para o catálogo global do Minha Carteira.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <AdminDefaultCategoryForm
            key={category?.id ?? "new"}
            category={category}
            isPending={isPending}
            onClose={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
