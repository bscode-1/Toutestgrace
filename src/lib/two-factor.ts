import crypto from "crypto";
import jwt from "jsonwebtoken";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { signToken, verifyToken, verifyPassword } from "@/lib/auth";
import { sendCodeEmail } from "@/lib/mailer";

export type Subject = { type: "admin" | "user"; id: string };
type Purpose = "LOGIN" | "ENABLE";

const CODE_TTL_MIN = 10;
const MAX_ATTEMPTS = 5;            // wrong tries before a code dies
const COOLDOWN_MS = 60 * 1000;     // between two sends
const MAX_CODES_PER_HOUR = 10;

const who = (s: Subject) => (s.type === "admin" ? { adminId: s.id } : { userId: s.id });

export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 2)}***@${domain}`;
}

function hashCode(s: Subject, purpose: Purpose, code: string) {
  return crypto
    .createHmac("sha256", process.env.JWT_SECRET as string)
    .update(`${s.type}:${s.id}:${purpose}:${code}`)
    .digest("hex");
}

async function recipient(s: Subject) {
  return s.type === "admin"
    ? prisma.superAdmin.findUnique({
        where: { id: s.id },
        select: { email: true, name: true, preferredLanguage: true },
      })
    : prisma.appUser.findUnique({
        where: { id: s.id },
        select: { email: true, name: true, preferredLanguage: true },
      });
}

/* ---------- sending codes ---------- */
export type SendResult =
  | { ok: true; emailHint: string }
  | { ok: false; error: string; status: number };

/**
 * quiet = used at login: if a fresh unused code was just sent, don't send another, reuse it.
 */
export async function issueAndSendCode(
  s: Subject,
  purpose: Purpose,
  opts: { quiet?: boolean } = {}
): Promise<SendResult> {
  const now = Date.now();
  const person = await recipient(s);
  if (!person) return { ok: false, status: 404, error: "Account not found" };

  const last = await prisma.emailCode.findFirst({
    where: { ...who(s), purpose },
    orderBy: { createdAt: "desc" },
  });
  const fresh =
    last && !last.usedAt && last.expiresAt.getTime() > now && now - last.createdAt.getTime() < COOLDOWN_MS;
  if (fresh) {
    if (opts.quiet) return { ok: true, emailHint: maskEmail(person.email) };
    const wait = Math.ceil((COOLDOWN_MS - (now - last!.createdAt.getTime())) / 1000);
    return { ok: false, status: 429, error: `Please wait ${wait}s before asking for another code.` };
  }

  const recent = await prisma.emailCode.count({
    where: { ...who(s), createdAt: { gt: new Date(now - 60 * 60 * 1000) } },
  });
  if (recent >= MAX_CODES_PER_HOUR) {
    return { ok: false, status: 429, error: "Too many codes requested. Try again in an hour." };
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.$transaction([
    prisma.emailCode.updateMany({
      where: { ...who(s), purpose, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.emailCode.create({
      data: {
        ...who(s),
        purpose,
        codeHash: hashCode(s, purpose, code),
        expiresAt: new Date(now + CODE_TTL_MIN * 60 * 1000),
      },
    }),
  ]);

  try {
    await sendCodeEmail({
      to: person.email,
      name: person.name,
      code,
      purpose,
      lang: person.preferredLanguage,
    });
  } catch (err) {
    console.error("Two-step email failed:", err);
    return { ok: false, status: 500, error: "We couldn't send the code. Please try again." };
  }
  return { ok: true, emailHint: maskEmail(person.email) };
}

/* ---------- checking codes ---------- */
export async function verifyCode(
  s: Subject,
  purpose: Purpose,
  input: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const code = input.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false, error: "Enter the 6-digit code" };

  const rec = await prisma.emailCode.findFirst({
    where: { ...who(s), purpose, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!rec) return { ok: false, error: "That code has expired. Ask for a new one." };
  if (rec.attempts >= MAX_ATTEMPTS) {
    return { ok: false, error: "Too many wrong tries. Ask for a new code." };
  }

  const expected = Buffer.from(rec.codeHash, "hex");
  const given = Buffer.from(hashCode(s, purpose, code), "hex");
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    await prisma.emailCode.update({ where: { id: rec.id }, data: { attempts: { increment: 1 } } });
    return { ok: false, error: "That code is not right" };
  }

  // atomic: a code can only be used once
  const { count } = await prisma.emailCode.updateMany({
    where: { id: rec.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  return count === 1 ? { ok: true } : { ok: false, error: "That code was already used" };
}

/* ---------- account state ---------- */
export async function getTwoFactorState(s: Subject) {
  const row =
    s.type === "admin"
      ? await prisma.superAdmin.findUnique({ where: { id: s.id }, select: { twoFactorEnabled: true, email: true } })
      : await prisma.appUser.findUnique({ where: { id: s.id }, select: { twoFactorEnabled: true, email: true } });
  return row ? { enabled: row.twoFactorEnabled, email: row.email } : null;
}

export async function setTwoFactorEnabled(s: Subject, value: boolean) {
  if (s.type === "admin") {
    await prisma.superAdmin.update({ where: { id: s.id }, data: { twoFactorEnabled: value } });
  } else {
    await prisma.appUser.update({ where: { id: s.id }, data: { twoFactorEnabled: value } });
  }
  await prisma.emailCode.deleteMany({ where: who(s) });
}

export async function passwordMatches(s: Subject, password: string) {
  const row =
    s.type === "admin"
      ? await prisma.superAdmin.findUnique({ where: { id: s.id }, select: { passwordHash: true } })
      : await prisma.appUser.findUnique({ where: { id: s.id }, select: { passwordHash: true } });
  return !!row && (await verifyPassword(password, row.passwordHash));
}

export async function audit(s: Subject, action: string) {
  await prisma.auditLog.create({
    data: {
      entityType: s.type === "admin" ? "SUPER_ADMIN" : "APP_USER",
      entityId: s.id,
      action,
      ...(s.type === "admin" ? { performedByAdminId: s.id } : { performedByUserId: s.id }),
    },
  });
}

/* ---------- challenge token: signed with a DIFFERENT secret, so verifyToken() rejects it ---------- */
type Challenge = { sub: string; kind: "admin" | "user"; purpose: "login" };
const challengeSecret = () => `${process.env.JWT_SECRET}:2fa`;

export function signChallenge(c: Challenge): string {
  return jwt.sign(c, challengeSecret(), { expiresIn: "10m" });
}

export function verifyChallenge(token: string): Challenge | null {
  try {
    const d = jwt.verify(token, challengeSecret()) as Challenge;
    return d.purpose === "login" ? d : null;
  } catch {
    return null;
  }
}

/* ---------- login gate ---------- */
export function isTwoFactorRequired(role: string): boolean {
  return (process.env.TWO_FACTOR_REQUIRED_ROLES ?? "")
    .split(",")
    .map((r) => r.trim())
    .filter(Boolean)
    .includes(role);
}

export type Gate = { status: number; body: Record<string, unknown> };

/** Called by both login routes after the password is right. null = sign in as usual. */
export async function twoFactorGate(s: Subject, role: string, enabled: boolean): Promise<Gate | null> {
  if (!enabled && !isTwoFactorRequired(role)) return null;

  const sent = await issueAndSendCode(s, "LOGIN", { quiet: true });
  if (!sent.ok) return { status: sent.status, body: { error: sent.error } };

  return {
    status: 200,
    body: {
      twoFactorRequired: true,
      challengeToken: signChallenge({ sub: s.id, kind: s.type, purpose: "login" }),
      emailHint: sent.emailHint,
    },
  };
}

/** Builds the same { token, user } the login routes return. */
export async function issueSession(s: Subject) {
  if (s.type === "admin") {
    const a = await prisma.superAdmin.findUnique({ where: { id: s.id } });
    if (!a || !a.isActive) return null;
    return {
      token: signToken({ id: a.id, role: "SUPER_ADMIN" }),
      user: { id: a.id, name: a.name, email: a.email, role: "SUPER_ADMIN" },
    };
  }
  const u = await prisma.appUser.findUnique({ where: { id: s.id } });
  if (!u || !u.isActive) return null;
  return {
    token: signToken({ id: u.id, role: u.role, branchId: u.branchId }),
    user: { id: u.id, name: u.name, email: u.email, role: u.role, branchId: u.branchId },
  };
}

/** Who is calling the account endpoints (a normal signed-in session). */
export function subjectFromRequest(req: NextRequest): { subject: Subject; role: string } | null {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const session = verifyToken(header.slice(7));
  if (!session || session.mustChangePassword) return null;
  return {
    subject: { type: session.role === "SUPER_ADMIN" ? "admin" : "user", id: session.id },
    role: session.role,
  };
}