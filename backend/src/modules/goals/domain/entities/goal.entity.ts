import { GoalStatus } from "../enums/goal.enums.js";

const SAO_PAULO_TIMEZONE = "America/Sao_Paulo";

function getCivilDatePartsInSaoPaulo(referenceDate: Date): {
  year: number;
  month: number;
  day: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: SAO_PAULO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(referenceDate);
  const map = new Map(parts.map((part) => [part.type, part.value]));

  return {
    year: Number(map.get("year") ?? referenceDate.getUTCFullYear()),
    month: Number(map.get("month") ?? referenceDate.getUTCMonth() + 1),
    day: Number(map.get("day") ?? referenceDate.getUTCDate()),
  };
}

export interface GoalProps {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  targetAmount: number | null;
  currentAmount: number;
  targetDate: Date | null;
  status: GoalStatus;
  completedAt: Date | null;
  convertedGroupId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export class Goal {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly description: string | null;
  readonly color: string | null;
  readonly icon: string | null;
  readonly targetAmount: number | null;
  readonly currentAmount: number;
  readonly targetDate: Date | null;
  readonly status: GoalStatus;
  readonly completedAt: Date | null;
  readonly convertedGroupId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: GoalProps) {
    this.id = props.id;
    this.userId = props.userId;
    this.name = props.name;
    this.description = props.description;
    this.color = props.color;
    this.icon = props.icon;
    this.targetAmount = props.targetAmount;
    this.currentAmount = props.currentAmount;
    this.targetDate = props.targetDate;
    this.status = props.status;
    this.completedAt = props.completedAt;
    this.convertedGroupId = props.convertedGroupId ?? null;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  /**
   * Retorna o percentual de progresso (0 a 100) ou null quando não há valor-alvo.
   */
  getProgressPercentage(): number | null {
    if (this.targetAmount === null || this.targetAmount <= 0) {
      return null;
    }
    return Math.min(100, Math.round((this.currentAmount / this.targetAmount) * 10000) / 100);
  }

  /**
   * Retorna o valor restante para atingir o objetivo ou null quando não há valor-alvo.
   */
  getRemainingAmount(): number | null {
    if (this.targetAmount === null) {
      return null;
    }
    return Math.max(0, Math.round((this.targetAmount - this.currentAmount) * 100) / 100);
  }

  /**
   * Retorna o valor mensal necessário para atingir a meta até a data-alvo usando
   * contagem inclusiva de meses do calendário (incluindo o mês atual e o mês final,
   * arredondado para cima em centavos), ou null quando não há valor-alvo,
   * data-alvo ou a meta já foi convertida em grupo.
   */
  getMonthlyRequiredAmount(referenceDate: Date = new Date()): number | null {
    if (this.status === GoalStatus.CONVERTED) {
      return null;
    }
    if (this.targetAmount === null || this.targetAmount <= 0 || this.targetDate === null) {
      return null;
    }

    const remainingAmount = this.getRemainingAmount();
    if (remainingAmount === null) {
      return null;
    }
    if (this.status === GoalStatus.COMPLETED || remainingAmount === 0) {
      return 0;
    }

    const today = getCivilDatePartsInSaoPaulo(referenceDate);
    const targetYear = this.targetDate.getUTCFullYear();
    const targetMonth = this.targetDate.getUTCMonth() + 1;
    const monthsRemaining = Math.max(
      1,
      (targetYear - today.year) * 12 + (targetMonth - today.month) + 1,
    );

    const remainingCents = Math.round(remainingAmount * 100);
    return Math.ceil(remainingCents / monthsRemaining) / 100;
  }
}
