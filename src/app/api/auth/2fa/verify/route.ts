import { NextRequest, NextResponse } from "next/server";
import { verifyChallenge, verifyCode, issueSession } from "@/lib/two-factor";

export async function POST(req: NextRequest) {
  const { challengeToken, code } = (await req.json().catch(() => ({}))) as {
    challengeToken?: string;
    code?: string;
  };
  if (!challengeToken || !code) {
    return NextResponse.json({ error: "Enter your code" }, { status: 400 });
  }

  const challenge = verifyChallenge(challengeToken);
  if (!challenge) {
    return NextResponse.json({ error: "Your sign-in expired. Please start again." }, { status: 401 });
  }

  const subject = { type: challenge.kind, id: challenge.sub };
  const result = await verifyCode(subject, "LOGIN", code);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  const session = await issueSession(subject);
  if (!session) return NextResponse.json({ error: "Account is not active" }, { status: 401 });
  return NextResponse.json(session);
}