import { NextRequest, NextResponse } from "next/server";
import { subjectFromRequest, getTwoFactorState, issueAndSendCode } from "@/lib/two-factor";

export async function POST(req: NextRequest) {
  const who = subjectFromRequest(req);
  if (!who) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const state = await getTwoFactorState(who.subject);
  if (state?.enabled) {
    return NextResponse.json({ error: "Two-step verification is already on" }, { status: 400 });
  }

  const sent = await issueAndSendCode(who.subject, "ENABLE");
  if (!sent.ok) return NextResponse.json({ error: sent.error }, { status: sent.status });
  return NextResponse.json({ emailHint: sent.emailHint });
}