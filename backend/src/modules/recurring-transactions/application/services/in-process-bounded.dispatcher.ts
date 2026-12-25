import type { IRecurringRuleExecutionDispatcher } from "../interfaces/recurring-rule-execution-dispatcher.interface.js";

/** Despachante em processo com limite fixo de concorrência por lote. */
export class InProcessBoundedDispatcher implements IRecurringRuleExecutionDispatcher {
  constructor(private readonly maxConcurrency: number = 5) {
    if (!Number.isInteger(maxConcurrency) || maxConcurrency < 1) {
      throw new RangeError("A concorrência máxima do despachante deve ser um inteiro positivo.");
    }
  }

  async dispatch<T>(items: readonly T[], worker: (item: T) => Promise<void>): Promise<void> {
    if (items.length === 0) return;

    const workerCount = Math.min(this.maxConcurrency, items.length);
    let nextIndex = 0;

    const runners = Array.from({ length: workerCount }, async () => {
      while (true) {
        const currentIndex = nextIndex;
        nextIndex += 1;
        if (currentIndex >= items.length) return;
        await worker(items[currentIndex]!);
      }
    });

    await Promise.all(runners);
  }
}
