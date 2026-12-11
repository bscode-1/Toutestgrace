import { NextRequest, NextResponse } from "next/server";
import { subjectFromRequest, verifyCode, setTwoFactorEnabled, audit } from "@/lib/two-factor";

export async function POST(req: NextRequest) {
  const who = subjectFromRequest(req);
  if (!who) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  const result = await verifyCode(who.subject, "ENABLE", code ?? "");
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  await setTwoFactorEnabled(who.subject, true);
  await audit(who.subject, "TWO_FACTOR_ENABLED");
  return NextResponse.json({ success: true });
}