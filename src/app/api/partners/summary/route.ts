import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";

// GET /api/partners/summary — per-partner totals + overall totals
export async function GET(req: NextRequest) {
  const auth = await requirePermission(req, "VIEW_PARTNERS");
  if (auth instanceof NextResponse) return auth;

  const [partners, given, returned, distributed] = await Promise.all([
    prisma.partner.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.fundSource.groupBy({ by: ["partnerId"], _sum: { cashValue: true } }),
    prisma.branchCapitalReturn.groupBy({ by: ["partnerId"], _sum: { amount: true } }),
    prisma.partnerDistribution.groupBy({
      by: ["partnerId"],
      _sum: { amount: true, chargeAmount: true },
    }),
  ]);

  const givenBy = new Map(given.map((g) => [g.partnerId, Number(g._sum.cashValue ?? 0)]));
  const returnedBy = new Map(returned.map((r) => [r.partnerId, Number(r._sum.amount ?? 0)]));
  const distBy = new Map(
    distributed.map((d) => [
      d.partnerId,
      { amount: Number(d._sum.amount ?? 0), charges: Number(d._sum.chargeAmount ?? 0) },
    ])
  );

  const rows = partners.map((p) => {
    const g = givenBy.get(p.id) ?? 0;
    const r = returnedBy.get(p.id) ?? 0;
    const d = distBy.get(p.id) ?? { amount: 0, charges: 0 };
    return {
      id: p.id,
      name: p.name,
      given: g,
      returned: r,
      distributed: d.amount,
      charges: d.charges,
      balance: g + r - d.amount - d.charges,
    };
  });

  const totals = rows.reduce(
    (t, r) => ({
      given: t.given + r.given,
      returned: t.returned + r.returned,
      distributed: t.distributed + r.distributed,
      charges: t.charges + r.charges,
      balance: t.balance + r.balance,
    }),
    { given: 0, returned: 0, distributed: 0, charges: 0, balance: 0 }
  );

  return NextResponse.json({ rows, totals });
}