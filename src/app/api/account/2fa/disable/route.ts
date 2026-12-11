import { NextRequest, NextResponse } from "next/server";
import {
  subjectFromRequest, passwordMatches, setTwoFactorEnabled, isTwoFactorRequired, audit,
} from "@/lib/two-factor";

export async function POST(req: NextRequest) {
  const who = subjectFromRequest(req);
  if (!who) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (isTwoFactorRequired(who.role)) {
    return NextResponse.json({ error: "Your role requires two-step verification." }, { status: 403 });
  }

  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!password || !(await passwordMatches(who.subject, password))) {
    return NextResponse.json({ error: "Password is incorrect" }, { status: 400 });
  }

  await setTwoFactorEnabled(who.subject, false);
  await audit(who.subject, "TWO_FACTOR_DISABLED");
  return NextResponse.json({ success: true });
}