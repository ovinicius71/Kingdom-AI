export class BudgetTracker {
  private spent = 0;

  constructor(public capUsd: number) {}

  add(costUsd: number): void {
    if (Number.isFinite(costUsd) && costUsd > 0) this.spent += costUsd;
  }

  get spentUsd(): number {
    return this.spent;
  }

  get exceeded(): boolean {
    return this.spent >= this.capUsd;
  }
}
