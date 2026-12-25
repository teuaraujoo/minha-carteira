/**
 * Fronteira isolada para despacho concorrente de regras recorrentes vencidas.
 * Permite substituir a execução em memória por uma fila distribuída sem alterar o serviço.
 */
export interface IRecurringRuleExecutionDispatcher {
  dispatch<T>(items: readonly T[], worker: (item: T) => Promise<void>): Promise<void>;
}
