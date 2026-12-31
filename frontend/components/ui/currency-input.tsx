"use client";

import {
  useRef,
  type ChangeEvent,
  type ClipboardEvent,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type Ref,
} from "react";

import { Input } from "@/components/ui/input";
import {
  applyCurrencySign,
  maskCurrencyRightToLeft,
  parsePastedCurrencyToMasked,
} from "@/lib/currency-input";
import { cn } from "@/lib/utils";

export interface CurrencyInputProps
  extends Omit<
    ComponentProps<typeof Input>,
    "type" | "value" | "defaultValue" | "onChange" | "inputMode"
  > {
  value: string;
  onValueChange: (formattedValue: string) => void;
  allowNegative?: boolean;
  allowEmpty?: boolean;
  showPrefix?: boolean;
  ref?: Ref<HTMLInputElement>;
}

function moveCaretToEnd(input: HTMLInputElement | null) {
  if (!input) return;
  const end = input.value.length;
  try {
    input.setSelectionRange(end, end);
  } catch {
    // Alguns tipos/navegadores podem ignorar seleção quando o campo está desabilitado.
  }
}

/**
 * Campo monetário em reais (BRL) com digitação da direita para a esquerda (estilo PIX).
 * Mantém teclado numérico no mobile, prefixo "R$" fixo e suporte opcional a saldo negativo.
 */
export function CurrencyInput({
  value,
  onValueChange,
  allowNegative = false,
  allowEmpty = false,
  showPrefix = true,
  disabled,
  className,
  placeholder = "0,00",
  onFocus,
  onClick,
  onKeyDown,
  onPaste,
  ref,
  ...props
}: CurrencyInputProps) {
  const internalRef = useRef<HTMLInputElement | null>(null);

  const assignRef = (node: HTMLInputElement | null) => {
    internalRef.current = node;
    if (typeof ref === "function") {
      ref(node);
    } else if (ref && typeof ref === "object") {
      (ref as { current: HTMLInputElement | null }).current = node;
    }
  };

  const isNegative = allowNegative && value.startsWith("-");

  const scheduleCaretEnd = (target?: HTMLInputElement | null) => {
    const el = target ?? internalRef.current;
    if (!el) return;
    window.requestAnimationFrame(() => moveCaretToEnd(el));
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextFormatted = maskCurrencyRightToLeft(event.target.value, {
      allowNegative,
      allowEmpty,
    });
    onValueChange(nextFormatted);
    scheduleCaretEnd(event.target);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || disabled) return;

    if (allowNegative && event.key === "-") {
      event.preventDefault();
      onValueChange(applyCurrencySign(value, "toggle", allowEmpty));
      scheduleCaretEnd(event.currentTarget);
      return;
    }

    if (allowNegative && event.key === "+") {
      event.preventDefault();
      onValueChange(applyCurrencySign(value, "positive", allowEmpty));
      scheduleCaretEnd(event.currentTarget);
      return;
    }

    // Se o valor atual estiver em "-0,00" e o usuário pressionar Backspace, remove o sinal.
    if (
      event.key === "Backspace" &&
      (value === "-0,00" || value === "-")
    ) {
      event.preventDefault();
      onValueChange(allowEmpty ? "" : "0,00");
      scheduleCaretEnd(event.currentTarget);
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    onPaste?.(event);
    if (event.defaultPrevented || disabled) return;

    const pasted = event.clipboardData?.getData("text") ?? "";
    const parsed = parsePastedCurrencyToMasked(pasted, {
      allowNegative,
      allowEmpty,
    });
    if (parsed !== null) {
      event.preventDefault();
      onValueChange(parsed);
      scheduleCaretEnd(event.currentTarget);
    }
  };

  const handleFocus = (event: FocusEvent<HTMLInputElement>) => {
    onFocus?.(event);
    scheduleCaretEnd(event.currentTarget);
  };

  const handleClick = (event: MouseEvent<HTMLInputElement>) => {
    onClick?.(event);
    scheduleCaretEnd(event.currentTarget);
  };

  const handleToggleSign = () => {
    if (disabled) return;
    onValueChange(applyCurrencySign(value, "toggle", allowEmpty));
    internalRef.current?.focus();
    scheduleCaretEnd();
  };

  return (
    <div className="relative flex w-full items-center">
      {showPrefix ? (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute left-3.5 select-none text-sm font-medium text-muted-foreground",
            disabled && "opacity-50",
          )}
        >
          R$
        </span>
      ) : null}

      <Input
        ref={assignRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onFocus={handleFocus}
        onClick={handleClick}
        className={cn(
          "tabular-nums",
          showPrefix && "pl-10",
          allowNegative && "pr-12",
          isNegative && "text-destructive",
          className,
        )}
        {...props}
      />

      {allowNegative ? (
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={handleToggleSign}
          aria-label={
            isNegative
              ? "Tornar saldo positivo"
              : "Tornar saldo negativo"
          }
          title={
            isNegative
              ? "Saldo negativo (toque para positivo)"
              : "Saldo positivo (toque para negativo)"
          }
          className={cn(
            "absolute right-1.5 inline-flex h-7 min-w-8 cursor-pointer items-center justify-center rounded-lg border px-1.5 text-xs font-semibold transition-colors",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40",
            isNegative
              ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20"
              : "border-border bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {isNegative ? "−" : "+/−"}
        </button>
      ) : null}
    </div>
  );
}
