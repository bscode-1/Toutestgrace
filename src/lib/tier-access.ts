import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { requirePermission } from "@/lib/require-permission";

export type TierActor = { kind: "ADMIN" | "MANAGER"; id: string };

/**
 * Who may touch commission tiers of `branchId`:
 *  - BRANCH_MANAGER: only when branchId is their own branch
 *  - TELLER: never
 *  - everyone else: must pass the existing admin permission check
 */
export async function requireTierAccess(
  req: NextRequest,
  branchId: string,
  adminPerm: Parameters<typeof requirePermission>[1]
): Promise<TierActor | NextResponse> {
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.replace("Bearer ", "") : null;
  const payload = token ? verifyToken(token) : null;

  if (!payload) {
    return NextResponse.json({ error: "Missing or invalid Authorization header" }, { status: 401 });
  }

  if (payload.role === "BRANCH_MANAGER") {
    if (payload.branchId !== branchId) {
      return NextResponse.json({ error: "You can only manage your own branch's tariffs" }, { status: 403 });
    }
    return { kind: "MANAGER", id: payload.id };
  }

  if (payload.role === "TELLER") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const auth = await requirePermission(req, adminPerm);
  if (auth instanceof NextResponse) return auth;
  return { kind: "ADMIN", id: auth.id };
}

export function auditActor(actor: TierActor) {
  return actor.kind === "ADMIN"
    ? { performedByAdminId: actor.id }
    : { performedByUserId: actor.id };
}