import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword, signToken } from "@/lib/auth";
import { twoFactorGate } from "@/lib/two-factor";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const body = await req.json();
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { email, password } = parsed.data;

  const user = await prisma.appUser.findUnique({ where: { email } });

  if (!user || !user.isActive) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const validPassword = await verifyPassword(password, user.passwordHash);

  if (!validPassword) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  // password is right: if two-step is on (or required for this role), send the code instead of a session
  const gate = await twoFactorGate({ type: "user", id: user.id }, user.role, user.twoFactorEnabled);
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const token = signToken({
    id: user.id,
    role: user.role as "TELLER" | "BRANCH_MANAGER",
    branchId: user.branchId,
  });

  return NextResponse.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, branchId: user.branchId },
  });
}