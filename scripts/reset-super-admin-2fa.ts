import { prisma } from "../src/lib/prisma";

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error("Usage: reset-super-admin-2fa.ts <super-admin-email>");

  const admin = await prisma.superAdmin.findUnique({ where: { email } });
  if (!admin) throw new Error("Super admin not found");

  await prisma.superAdmin.update({ where: { id: admin.id }, data: { twoFactorEnabled: false } });
  await prisma.emailCode.deleteMany({ where: { adminId: admin.id } });
  await prisma.auditLog.create({
    data: {
      entityType: "SUPER_ADMIN",
      entityId: admin.id,
      action: "TWO_FACTOR_RESET_SCRIPT",
      performedByAdminId: admin.id,
    },
  });
  console.log("Two-step verification turned off for", email);
}

main().finally(() => process.exit(0));