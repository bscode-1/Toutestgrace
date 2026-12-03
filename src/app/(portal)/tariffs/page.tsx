// app/(portal)/tariffs/page.tsx  (server component)
import { getBranchTariffs } from "@/lib/tariffs";

export default async function TariffsPage({ senderBranchId }: { senderBranchId: string }) {
  const routes = await getBranchTariffs(senderBranchId);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {routes.map(({ destination, tiers }) => (
        <section key={destination.id} className="rounded border border-slate-200 bg-white">
          <header className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
            <h3 className="text-sm font-medium">To {destination.name}</h3>
            {tiers.length === 0 && (
              <span className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-700">
                No tariff configured
              </span>
            )}
          </header>
          {tiers.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="px-4 py-2">Range</th>
                  <th className="px-4 py-2 text-right">Commission</th>
                </tr>
              </thead>
              <tbody>
                {tiers.map((t) => (
                  <tr key={t.id} className="border-t border-slate-100">
                    <td className="px-4 py-2 tabular-nums">
                      {Number(t.minAmount).toLocaleString()} – {Number(t.maxAmount).toLocaleString()}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {t.commissionType === "FLAT"
                        ? Number(t.commissionFlatAmount).toLocaleString()
                        : `${Number(t.commissionPercent)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
    </div>
  );
}