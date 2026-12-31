/**
 * Utilitários de máscara monetária em reais (BRL) com digitação da direita para a esquerda
 * (padrão bancário / PIX), operando sobre centavos inteiros para evitar ruído de ponto flutuante.
 */

export const MAX_CURRENCY_CENTS = 99_999_999_999; // R$ 999.999.999,99
const MAX_CURRENCY_DIGITS = 11;

export interface CurrencyMaskOptions {
  allowNegative?: boolean;
  allowEmpty?: boolean;
}

/**
 * Formata um inteiro de centavos no padrão brasileiro (ex.: 125050 -> "1.250,50").
 */
export function formatCentsToPtBr(cents: number, isNegative = false): string {
  const safeCents = Math.min(
    MAX_CURRENCY_CENTS,
    Math.max(0, Math.trunc(Math.abs(cents))),
  );
  const integerPart = Math.floor(safeCents / 100);
  const decimalPart = String(safeCents % 100).padStart(2, "0");
  const formattedInteger = String(integerPart).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ".",
  );
  const prefix = isNegative && safeCents > 0 ? "-" : "";
  return `${prefix}${formattedInteger},${decimalPart}`;
}

/**
 * Converte um valor numérico (ex.: vindo da API) para o texto mascarado BRL.
 */
export function formatNumberToCurrencyInput(
  value: number | null | undefined,
  options?: { allowNegative?: boolean; emptyWhenZero?: boolean },
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  const cents = Math.round(Math.abs(value) * 100);
  if (cents === 0 && options?.emptyWhenZero) {
    return "";
  }
  const isNegative = Boolean(options?.allowNegative && value < 0 && cents > 0);
  return formatCentsToPtBr(cents, isNegative);
}

/**
 * Aplica máscara de digitação da direita para a esquerda (estilo PIX):
 * cada dígito entra pelos centavos e desloca os anteriores para a esquerda.
 */
export function maskCurrencyRightToLeft(
  rawValue: string,
  options?: CurrencyMaskOptions,
): string {
  const allowNegative = Boolean(options?.allowNegative);
  const allowEmpty = Boolean(options?.allowEmpty);

  const hasMinus = allowNegative && rawValue.includes("-");
  const digitsOnly = rawValue.replace(/\D/g, "");

  if (digitsOnly.length === 0) {
    return allowEmpty ? "" : "0,00";
  }

  const trimmedDigits = digitsOnly.replace(/^0+/, "");
  if (trimmedDigits.length === 0) {
    return allowEmpty ? "" : "0,00";
  }

  const clampedDigits = trimmedDigits.slice(0, MAX_CURRENCY_DIGITS);
  const cents = Number.parseInt(clampedDigits, 10);
  if (!Number.isFinite(cents) || cents === 0) {
    return allowEmpty ? "" : "0,00";
  }

  return formatCentsToPtBr(cents, hasMinus);
}

/**
 * Alterna ou define o sinal negativo no texto mascarado (para campos que aceitam saldo negativo).
 */
export function applyCurrencySign(
  currentValue: string,
  mode: "toggle" | "negative" | "positive",
  allowEmpty = false,
): string {
  const trimmed = currentValue.trim();
  const isCurrentlyNegative = trimmed.startsWith("-");
  const withoutSign = trimmed.replace(/^-/, "");
  const baseValue = withoutSign || (allowEmpty ? "" : "0,00");

  if (mode === "positive") {
    return baseValue;
  }

  const nextNegative = mode === "negative" ? true : !isCurrentlyNegative;
  if (!nextNegative) {
    return baseValue;
  }

  return `-${baseValue || "0,00"}`;
}

/**
 * Converte texto mascarado (ex.: "1.250,50", "-320,00", "0,00") ou formato decimal padrão
 * em número finito com 2 casas decimais; retorna NaN para texto vazio ou inválido.
 */
export function parseCurrencyInput(rawValue: string): number {
  const cleaned = rawValue
    .trim()
    .replace(/\u00A0/g, "")
    .replace(/\s+/g, "")
    .replace(/^R\$/i, "");

  if (!cleaned || cleaned === "-") {
    return Number.NaN;
  }

  // Formato brasileiro com vírgula decimal: "1.250,50" ou "-1250,5"
  if (/^-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,2}$/.test(cleaned)) {
    const parsed = Number(cleaned.replace(/\./g, "").replace(",", "."));
    return Object.is(parsed, -0) ? 0 : parsed;
  }

  // Formato canônico com ponto decimal ou inteiro: "1250.50" ou "-1250"
  if (/^-?\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    const parsed = Number(cleaned);
    return Object.is(parsed, -0) ? 0 : parsed;
  }

  return Number.NaN;
}

/**
 * Interpreta texto colado da área de transferência (ex.: "R$ 1.250,50", "1250.50", "250")
 * preservando o valor monetário real ao colar no campo mascarado.
 */
export function parsePastedCurrencyToMasked(
  pastedText: string,
  options?: CurrencyMaskOptions,
): string | null {
  const cleaned = pastedText
    .trim()
    .replace(/\u00A0/g, "")
    .replace(/\s+/g, "")
    .replace(/^R\$/i, "");

  if (!cleaned) return null;

  const parsed = parseCurrencyInput(cleaned);
  if (Number.isFinite(parsed)) {
    const isNegative = Boolean(options?.allowNegative && parsed < 0);
    const cents = Math.round(Math.abs(parsed) * 100);
    if (cents === 0) {
      return options?.allowEmpty ? "" : "0,00";
    }
    return formatCentsToPtBr(cents, isNegative);
  }

  // Fallback para textos com separadores mistos: extrai dígitos como centavos.
  const digits = cleaned.replace(/\D/g, "");
  if (!digits) return null;
  return maskCurrencyRightToLeft(
    options?.allowNegative && cleaned.startsWith("-") ? `-${digits}` : digits,
    options,
  );
}
