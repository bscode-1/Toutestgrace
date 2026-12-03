// src/lib/tier-overlap.ts
import { prisma } from "@/lib/prisma";

/** Returns an existing active tier on the same route whose range overlaps [min, max], if any. */
export async function findOverlappingTier(opts: {
  branchId: string;
  receiverBranchId: string;
  min: number;
  max: number;
  excludeTierId?: string;
}) {
  return prisma.commissionTier.findFirst({
    where: {
      branchId: opts.branchId,
      receiverBranchId: opts.receiverBranchId,
      activeTo: null,
      ...(opts.excludeTierId ? { id: { not: opts.excludeTierId } } : {}),
      minAmount: { lte: opts.max },
      maxAmount: { gte: opts.min },
    },
  });
}