import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTierAccess, auditActor } from "@/lib/tier-access";
import { findOverlappingTier } from "@/lib/tier-overlap";

const updateTierSchema = z
  .object({
    minAmount: z.number().nonnegative(),
    maxAmount: z.number().positive(),
    commissionType: z.enum(["PERCENTAGE", "FLAT"]),
    commissionPercent: z.number().min(0).max(100).optional(),
    commissionFlatAmount: z.number().min(0).optional(),
  })
  .refine(
    (data) =>
      (data.commissionType === "PERCENTAGE" && data.commissionPercent !== undefined) ||
      (data.commissionType === "FLAT" && data.commissionFlatAmount !== undefined),
    { message: "commissionPercent is required for PERCENTAGE type, commissionFlatAmount for FLAT type" }
  );

// PATCH — versioned edit: closes the old tier and creates a new one on the SAME route
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ branchId: string; tierId: string }> }
) {
  const { branchId, tierId } = await params;
  const actor = await requireTierAccess(req, branchId, "VIEW_ROLES");
  if (actor instanceof NextResponse) return actor;

  const body = await req.json();
  const parsed = updateTierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await prisma.commissionTier.findUnique({ where: { id: tierId } });
  if (!existing || existing.branchId !== branchId) {
    return NextResponse.json({ error: "Commission tier not found for this branch" }, { status: 404 });
  }
  if (existing.activeTo !== null) {
    return NextResponse.json({ error: "This tier has already been retired" }, { status: 400 });
  }

  const { minAmount, maxAmount, commissionType, commissionPercent, commissionFlatAmount } = parsed.data;

  if (maxAmount <= minAmount) {
    return NextResponse.json({ error: "maxAmount must be greater than minAmount" }, { status: 400 });
  }

  const overlap = await findOverlappingTier({
    branchId,
    receiverBranchId: existing.receiverBranchId,
    min: minAmount,
    max: maxAmount,
    excludeTierId: tierId,
  });
  if (overlap) {
    return NextResponse.json(
      { error: `Range overlaps an existing tier (${overlap.minAmount} – ${overlap.maxAmount}) on this route` },
      { status: 400 }
    );
  }

  const now = new Date();

  const [, newTier] = await prisma.$transaction([
    prisma.commissionTier.update({ where: { id: tierId }, data: { activeTo: now } }),
    prisma.commissionTier.create({
      data: {
        branchId,
        receiverBranchId: existing.receiverBranchId,
        minAmount,
        maxAmount,
        commissionType,
        commissionPercent: commissionType === "PERCENTAGE" ? commissionPercent : null,
        commissionFlatAmount: commissionType === "FLAT" ? commissionFlatAmount : null,
      },
    }),
  ]);

  await prisma.auditLog.create({
    data: {
      entityType: "COMMISSION_TIER",
      entityId: newTier.id,
      action: "REVISED",
      ...auditActor(actor),
      metadata: {
        replacedTierId: tierId,
        receiverBranchId: existing.receiverBranchId,
        minAmount,
        maxAmount,
        commissionType,
        commissionPercent,
        commissionFlatAmount,
      },
    },
  });

  return NextResponse.json({ tier: newTier });
}

// DELETE — retire a tier (never a hard delete)
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ branchId: string; tierId: string }> }
) {
  const { branchId, tierId } = await params;
  const actor = await requireTierAccess(req, branchId, "MANAGE_PERMISSIONS");
  if (actor instanceof NextResponse) return actor;

  const existing = await prisma.commissionTier.findUnique({ where: { id: tierId } });
  if (!existing || existing.branchId !== branchId) {
    return NextResponse.json({ error: "Commission tier not found for this branch" }, { status: 404 });
  }
  if (existing.activeTo !== null) {
    return NextResponse.json({ error: "This tier is already retired" }, { status: 400 });
  }

  const tier = await prisma.commissionTier.update({
    where: { id: tierId },
    data: { activeTo: new Date() },
  });

  await prisma.auditLog.create({
    data: {
      entityType: "COMMISSION_TIER",
      entityId: tierId,
      action: "RETIRED",
      ...auditActor(actor),
      metadata: { receiverBranchId: existing.receiverBranchId },
    },
  });

  return NextResponse.json({ tier });
}