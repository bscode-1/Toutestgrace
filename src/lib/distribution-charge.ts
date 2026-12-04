export type ChargeType = "NONE" | "PERCENTAGE" | "FLAT";

/** Charge for a partner cash-out. Percentage applies to the cash-out amount. */
export function calculateDistributionCharge(
  amount: number,
  chargeType: ChargeType,
  chargeValue: number | null | undefined
): number {
  if (chargeType === "NONE" || chargeValue === null || chargeValue === undefined) return 0;
  if (chargeValue < 0) throw new Error("Charge cannot be negative");
  if (chargeType === "PERCENTAGE") {
    if (chargeValue > 100) throw new Error("Charge percent cannot exceed 100");
    return Math.round(amount * (chargeValue / 100) * 100) / 100;
  }
  return Math.round(chargeValue * 100) / 100;
}