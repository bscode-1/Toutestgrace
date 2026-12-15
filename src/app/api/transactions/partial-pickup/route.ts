import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/require-staff";
import { hasPermission } from "@/lib/permissions";
import { assertTellerCanPay, recordTellerLedgerEntry } from "@/lib/teller-ledger";
import { resolveWhen, backdateTellerEntry } from "@/lib/entry-date";

const withdrawSchema = z.object({
  amount: z.number().positive(),
  pickupCode: z.string().min(1),
  entryDate: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const auth = requireStaff(req);
  if (auth instanceof NextResponse) return auth;

  if (!(await hasPermission(auth.role, "COMPLETE_PICKUP"))) {
    return NextResponse.json({ error: "You don't have permission to complete pickups" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = withdrawSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { amount: withdrawAmount, pickupCode: code, entryDate } = parsed.data;

  const transaction = await prisma.transaction.findFirst({
    where: { pickupCode: code, status: { in: ["PENDING", "PARTIAL"] } },
  });

  if (!transaction) {
    return NextResponse.json(
      { error: "No pending or partial transaction found for this pickup code" },
      { status: 404 }
    );
  }

  if (transaction.receiverBranchId !== auth.branchId) {
    return NextResponse.json(
      { error: "This pickup code is not assigned to your branch" },
      { status: 403 }
    );
  }

  let when: Date;
  try {
    when = resolveWhen(entryDate, transaction.createdAt);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  const collected = Number(transaction.amountCollected);
  const total = Number(transaction.amountPayable);
  const remaining = total - collected;

  if (withdrawAmount > remaining + 0.005) {
    return NextResponse.json(
      { error: `Amount exceeds remaining balance. Remaining: $${remaining.toFixed(2)}` },
      { status: 400 }
    );
  }

  // Teller must have enough cash to pay out
  try {
    await assertTellerCanPay(auth.id, withdrawAmount);
  } catch (e: any) {
    if (e.code === "INSUFFICIENT_TELLER_BALANCE") {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    throw e;
  }

  const newCollected = collected + withdrawAmount;
  const isFullyCollected = Math.abs(total - newCollected) < 0.005;
  const newStatus = isFullyCollected ? "COMPLETED" : "PARTIAL";
  const receiptNumber = `PKP-${Date.now()}`;

  const [pickupEvent, updatedTransaction] = await prisma.$transaction(async (tx) => {
    const event = await tx.pickupEvent.create({
      data: {
        transactionId: transaction.id,
        amount: withdrawAmount,
        collectedById: auth.id,
        receiptNumber,
        createdAt: when,
      },
    });

    await recordTellerLedgerEntry(
      {
        tellerId: auth.id,
        type: "WITHDRAWAL_PAID",
        amount: withdrawAmount,
        refType: "PICKUP_EVENT",
        refId: event.id,
      },
      tx
    );
    if (entryDate) {
      await backdateTellerEntry(
        tx,
        { tellerId: auth.id, type: "WITHDRAWAL_PAID", refType: "PICKUP_EVENT", refId: event.id },
        when
      );
    }

    await tx.generalLedgerEntry.create({
      data: {
        branchId: transaction.receiverBranchId,
        amount: -withdrawAmount,
        transactionId: transaction.id,
        sourceType: "TRANSACTION",
        postedAt: when,
      },
    });

    const updated = await tx.transaction.update({
      where: { id: transaction.id },
      data: {
        amountCollected: newCollected,
        status: newStatus,
        ...(isFullyCollected ? { completedById: auth.id, completedAt: when } : {}),
      },
    });

    return [event, updated] as const;
  });

  await prisma.auditLog.create({
    data: {
      entityType: "TRANSACTION",
      entityId: transaction.id,
      action: "PARTIAL_PICKUP",
      performedByUserId: auth.id,
      metadata: {
        withdrawAmount,
        newCollected,
        newStatus,
        pickupEventId: pickupEvent.id,
        ...(entryDate ? { entryDate, backdated: true } : {}),
      },
    },
  });

  return NextResponse.json({
    pickupEvent,
    transaction: {
      ...updatedTransaction,
      remaining: total - newCollected,
    },
  });
}