import { prisma } from "@/lib/prisma";

export type CommissionMode = "DEDUCTED" | "PAID_BY_SENDER";

/**
 * Finds the active tier for the route (sender branch -> receiver branch)
 * and amount, then calculates commission, receiver payable and total charged.
 * No default exists: a route with no matching tier cannot transfer.
 */
export async function calculateCommission(
  branchId: string,
  receiverBranchId: string,
  amountSent: number,
  commissionMode: CommissionMode = "DEDUCTED"
) {
  const tier = await prisma.commissionTier.findFirst({
    where: {
      branchId,
      receiverBranchId,
      minAmount: { lte: amountSent },
      maxAmount: { gte: amountSent },
      activeTo: null,
    },
  });

  if (!tier) {
    throw new Error("No commission is configured for this route and amount. Ask the admin to set the tariff.");
  }

  let commissionAmount: number;

  if (tier.commissionType === "FLAT") {
    if (tier.commissionFlatAmount === null) {
      throw new Error(`Commission tier ${tier.id} is FLAT but has no flat amount configured`);
    }
    commissionAmount = Number(tier.commissionFlatAmount);
  } else {
    if (tier.commissionPercent === null) {
      throw new Error(`Commission tier ${tier.id} is PERCENTAGE but has no percent configured`);
    }
    commissionAmount = Math.round(amountSent * (Number(tier.commissionPercent) / 100) * 100) / 100;
  }

  let amountPayable: number;
  let totalCharged: number;

  if (commissionMode === "PAID_BY_SENDER") {
    amountPayable = amountSent;
    totalCharged = Math.round((amountSent + commissionAmount) * 100) / 100;
  } else {
    amountPayable = Math.round((amountSent - commissionAmount) * 100) / 100;
    totalCharged = amountSent;
  }

  return { tier, commissionAmount, amountPayable, totalCharged };
}