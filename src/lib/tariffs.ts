// lib/tariffs.ts
import { prisma } from "@/lib/prisma";

export async function getBranchTariffs(senderBranchId: string) {
  const [destinations, tiers] = await Promise.all([
    prisma.branch.findMany({
      where: { id: { not: senderBranchId } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.commissionTier.findMany({
      where: { branchId: senderBranchId, activeTo: null },
      orderBy: { minAmount: "asc" },
    }),
  ]);

  return destinations.map((dest) => ({
    destination: dest,
    tiers: tiers.filter((t) => t.receiverBranchId === dest.id),
  }));
}