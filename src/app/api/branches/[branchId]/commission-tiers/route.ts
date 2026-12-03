import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireTierAccess, auditActor } from "@/lib/tier-access";
import { findOverlappingTier } from "@/lib/tier-overlap";

const createTierSchema = z
  .object({
    receiverBranchId: z.string().uuid(),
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

// POST /api/branches/:branchId/commission-tiers (super admin, or the branch's own manager)
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ branchId: string }> }
) {
  const { branchId } = await params;
  const actor = await requireTierAccess(req, branchId, "VIEW_ROLES");
  if (actor instanceof NextResponse) return actor;

  const body = await req.json();
  const parsed = createTierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { receiverBranchId, minAmount, maxAmount, commissionType, commissionPercent, commissionFlatAmount } =
    parsed.data;

  if (maxAmount <= minAmount) {
    return NextResponse.json({ error: "maxAmount must be greater than minAmount" }, { status: 400 });
  }
  if (receiverBranchId === branchId) {
    return NextResponse.json({ error: "Destination must be a different branch" }, { status: 400 });
  }

  const [branch, receiver] = await Promise.all([
    prisma.branch.findUnique({ where: { id: branchId } }),
    prisma.branch.findUnique({ where: { id: receiverBranchId } }),
  ]);
  if (!branch) return NextResponse.json({ error: "Branch not found" }, { status: 404 });
  if (!receiver) return NextResponse.json({ error: "Destination branch not found" }, { status: 404 });

  const overlap = await findOverlappingTier({
    branchId,
    receiverBranchId,
    min: minAmount,
    max: maxAmount,
  });
  if (overlap) {
    return NextResponse.json(
      { error: `Range overlaps an existing tier (${overlap.minAmount} – ${overlap.maxAmount}) on this route` },
      { status: 400 }
    );
  }

  const tier = await prisma.commissionTier.create({
    data: {
      branchId,
      receiverBranchId,
      minAmount,
      maxAmount,
      commissionType,
      commissionPercent: commissionType === "PERCENTAGE" ? commissionPercent : null,
      commissionFlatAmount: commissionType === "FLAT" ? commissionFlatAmount : null,
    },
  });

  await prisma.auditLog.create({
    data: {
      entityType: "COMMISSION_TIER",
      entityId: tier.id,
      action: "CREATED",
      ...auditActor(actor),
      metadata: {
        branchId,
        receiverBranchId,
        minAmount,
        maxAmount,
        commissionType,
        commissionPercent,
        commissionFlatAmount,
      },
    },
  });

  return NextResponse.json({ tier }, { status: 201 });
}

// GET /api/branches/:branchId/commission-tiers (super admin, or the branch's own manager)
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ branchId: string }> }
) {
  const { branchId } = await params;
  const actor = await requireTierAccess(req, branchId, "MANAGE_PERMISSIONS");
  if (actor instanceof NextResponse) return actor;

  // FULL history (current + retired) so the history toggle can show everything
  const tiers = await prisma.commissionTier.findMany({
    where: { branchId },
    orderBy: [{ minAmount: "asc" }, { activeFrom: "desc" }],
  });

  return NextResponse.json({ tiers });
}