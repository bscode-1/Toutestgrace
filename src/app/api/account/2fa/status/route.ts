import { NextRequest, NextResponse } from "next/server";
import { subjectFromRequest, getTwoFactorState, isTwoFactorRequired, maskEmail } from "@/lib/two-factor";

export async function GET(req: NextRequest) {
  const who = subjectFromRequest(req);
  if (!who) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const state = await getTwoFactorState(who.subject);
  if (!state) return NextResponse.json({ error: "Account not found" }, { status: 404 });

  const forced = isTwoFactorRequired(who.role);
  return NextResponse.json({
    enabled: state.enabled || forced,
    forced,
    emailHint: maskEmail(state.email),
  });
}