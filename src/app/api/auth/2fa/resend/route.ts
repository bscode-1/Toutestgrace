import { NextRequest, NextResponse } from "next/server";
import { verifyChallenge, issueAndSendCode } from "@/lib/two-factor";

export async function POST(req: NextRequest) {
  const { challengeToken } = (await req.json().catch(() => ({}))) as { challengeToken?: string };
  const challenge = challengeToken ? verifyChallenge(challengeToken) : null;
  if (!challenge) {
    return NextResponse.json({ error: "Your sign-in expired. Please start again." }, { status: 401 });
  }

  const sent = await issueAndSendCode({ type: challenge.kind, id: challenge.sub }, "LOGIN");
  if (!sent.ok) return NextResponse.json({ error: sent.error }, { status: sent.status });
  return NextResponse.json({ emailHint: sent.emailHint });
}