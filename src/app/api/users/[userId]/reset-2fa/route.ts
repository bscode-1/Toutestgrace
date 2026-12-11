import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { auditActor } from "@/lib/audit-actor";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const guard = await requirePermission(req, "RESET_STAFF_PASSWORD");
  if (guard instanceof NextResponse) return guard;
  const { userId } = await params;

  const user = await prisma.appUser.findUnique({
    where: { id: userId },
    select: { id: true, twoFactorEnabled: true },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  await prisma.$transaction([
    prisma.appUser.update({ where: { id: userId }, data: { twoFactorEnabled: false } }),
    prisma.emailCode.deleteMany({ where: { userId } }),
    prisma.auditLog.create({
      data: {
        entityType: "APP_USER",
        entityId: userId,
        action: "TWO_FACTOR_RESET",
        ...auditActor(guard),
      },
    }),
  ]);

  return NextResponse.json({ success: true, hadTwoFactor: user.twoFactorEnabled });
}