import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/require-staff";
import { getBranchTariffs } from "@/lib/tariffs";

// GET /api/branch/me/tariffs — own branch's tariff to every other active branch
export async function GET(req: NextRequest) {
  const auth = requireStaff(req);
  if (auth instanceof NextResponse) return auth;

  const routes = await getBranchTariffs(auth.branchId as string);
  return NextResponse.json({ routes });
}