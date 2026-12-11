import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { auditActor } from "@/lib/audit-actor";
import { parseEntryDate } from "@/lib/entry-date";
import { calculateDistributionCharge, type ChargeType } from "@/lib/distribution-charge";

const schema = z.object({
  partnerId: z.string().min(1).optional(),          // cuid
  branchId: z.string().uuid().optional(),
  fundSourceId: z.union([z.string().uuid(), z.literal("RETURNED")]).optional(),
  amount: z.number().positive().optional(),
  notes: z.string().nullable().optional(),  
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  chargeType: z.enum(["NONE", "PERCENTAGE", "FLAT"]).optional(),
  chargeValue: z.number().min(0).nullable().optional(),
});

const NUMERIC_KEYS = new Set(["amount", "chargeValue", "chargeAmount"]);

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ distributionId: string }> }
) {
  const guard = await requirePermission(req, "MANAGE_PARTNERS");
  if (guard instanceof NextResponse) return guard;
  const { distributionId } = await params;

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const input = parsed.data;

  let newEntryDate: Date | undefined;
  try {
    newEntryDate = input.entryDate ? parseEntryDate(input.entryDate) : undefined;
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  const existing = await prisma.partnerDistribution.findUnique({ where: { id: distributionId } });
  if (!existing) return NextResponse.json({ error: "Cash-out record not found" }, { status: 404 });

  const newPartnerId = input.partnerId ?? existing.partnerId;
  const rawSource = input.fundSourceId ?? existing.fundSourceId; // may be null or "RETURNED"
  const newFundSourceId: string | null = rawSource === "RETURNED" ? null : rawSource;
  const newAmount = input.amount ?? Number(existing.amount);

  // Charge: recomputed from the (possibly new) amount, type and value
  const newChargeType = (input.chargeType ?? existing.chargeType) as ChargeType;
  const newChargeValue: number | null =
    newChargeType === "NONE"
      ? null
      : input.chargeValue !== undefined
      ? input.chargeValue
      : existing.chargeValue !== null
      ? Number(existing.chargeValue)
      : null;

  let newChargeAmount = 0;
  try {
    if (newChargeType !== "NONE" && newChargeValue === null) throw new Error("Enter the charge value");
    newChargeAmount = calculateDistributionCharge(newAmount, newChargeType, newChargeValue);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
  const newDebit = Math.round((newAmount + newChargeAmount) * 100) / 100;

  if (newFundSourceId) {
    // The (possibly new) fund source must belong to the (possibly new) partner
    const fundSource = await prisma.fundSource.findUnique({ where: { id: newFundSourceId } });
    if (!fundSource) return NextResponse.json({ error: "Cash-in source not found" }, { status: 404 });
    if (fundSource.partnerId !== newPartnerId) {
      return NextResponse.json(
        { error: "That cash-in source doesn't belong to the selected partner." },
        { status: 400 }
      );
    }

    // Everything taken from this source (excluding this record) + new amount + charge must fit
    const others = await prisma.partnerDistribution.findMany({
      where: { fundSourceId: newFundSourceId, id: { not: distributionId } },
    });
    const otherTotal = others.reduce((s, d) => s + Number(d.amount) + Number(d.chargeAmount), 0);
    if (otherTotal + newDebit > Number(fundSource.cashValue) + 0.005) {
      const room = Number(fundSource.cashValue) - otherTotal;
      return NextResponse.json(
        {
          error: `Amount plus charge exceeds what's left on cash-in ${fundSource.code} (${room.toFixed(
            2
          )} available).`,
        },
        { status: 400 }
      );
    }
  } else {
    // Paid from the returned-capital pool
    const [ret, usedByOthers] = await Promise.all([
      prisma.branchCapitalReturn.aggregate({
        where: { partnerId: newPartnerId },
        _sum: { amount: true },
      }),
      prisma.partnerDistribution.aggregate({
        where: { partnerId: newPartnerId, fundSourceId: null, id: { not: distributionId } },
        _sum: { amount: true, chargeAmount: true },
      }),
    ]);
    const room =
      Number(ret._sum.amount ?? 0) -
      Number(usedByOthers._sum.amount ?? 0) -
      Number(usedByOthers._sum.chargeAmount ?? 0);
    if (newDebit > room + 0.005) {
      return NextResponse.json(
        {
          error: `Amount plus charge exceeds the returned capital available (${Math.max(0, room).toFixed(2)}).`,
        },
        { status: 400 }
      );
    }
  }

  if (input.branchId) {
    const branch = await prisma.branch.findUnique({ where: { id: input.branchId } });
    if (!branch) return NextResponse.json({ error: "Branch not found" }, { status: 404 });
  }

  const data: Record<string, any> = {};
  const before: Record<string, any> = {};
  const after: Record<string, any> = {};

  // NOTE: the model field is `note` (POST + detail route use it); the edit modal sends `notes`
  const candidates: Record<string, any> = {
    partnerId: input.partnerId,
    branchId: input.branchId,
    fundSourceId: input.fundSourceId === undefined ? undefined : newFundSourceId,
    amount: input.amount,
    note: input.notes,
    entryDate: newEntryDate,
    chargeType: newChargeType,
    chargeValue: newChargeValue,
    chargeAmount: newChargeAmount,
  };
  for (const [k, v] of Object.entries(candidates)) {
    if (v === undefined) continue;
    const old = (existing as any)[k];
    const same =
      v instanceof Date
        ? +v === +new Date(old)
        : NUMERIC_KEYS.has(k)
        ? v === null || old === null
          ? v === old
          : Number(old) === Number(v)
        : old === v;
    if (same) continue;
    data[k] = v;
    before[k] = NUMERIC_KEYS.has(k) && old !== null ? Number(old) : old;
    after[k] = v;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ distribution: existing, unchanged: true });
  }

  const [updated] = await prisma.$transaction([
    prisma.partnerDistribution.update({ where: { id: distributionId }, data }),
    prisma.auditLog.create({
      data: {
        entityType: "PartnerDistribution",
        entityId: distributionId,
        action: "PARTNER_DISTRIBUTION_EDITED",
        metadata: { before, after },
        ...auditActor(guard),
      },
    }),
  ]);

  return NextResponse.json({ distribution: updated });
}