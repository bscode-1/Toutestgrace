"use client";

import { useEffect, useState } from "react";
import { apiFetch, getUser } from "@/lib/client-auth";

type Tier = {
  id: string;
  minAmount: string | number;
  maxAmount: string | number;
  commissionType: "PERCENTAGE" | "FLAT";
  commissionPercent: string | number | null;
  commissionFlatAmount: string | number | null;
};
type RouteTariff = { destination: { id: string; name: string }; tiers: Tier[] };

export default function BranchTariffsPage() {
  const [routes, setRoutes] = useState<RouteTariff[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const user = getUser();

  useEffect(() => {
    apiFetch("/api/branch/me/tariffs")
      .then((res) => (res.ok ? res.json() : { routes: [] }))
      .then((data) => setRoutes(data.routes || []))
      .finally(() => setLoading(false));
  }, []);

  const shown = routes.filter((r) =>
    r.destination.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Tariffs</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Commission from your branch to every other branch
          {user?.name ? "" : ""}
        </p>
      </div>

      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search destination branch"
        className="w-full sm:w-72 mb-5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />

      {loading && <p className="text-sm text-slate-500">Loading tariffs...</p>}

      {!loading && shown.length === 0 && (
        <p className="text-sm text-slate-500 dark:text-slate-400">No destination branches found.</p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {shown.map(({ destination, tiers }) => (
          <section
            key={destination.id}
            className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm overflow-hidden"
          >
            <header className="flex items-center justify-between px-5 py-3 border-b border-slate-100 dark:border-slate-700">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                To {destination.name}
              </h3>
              {tiers.length === 0 && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">
                  Not configured
                </span>
              )}
            </header>

            {tiers.length > 0 && (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
                    <th className="px-5 py-2 font-medium">Amount range</th>
                    <th className="px-5 py-2 font-medium text-right">Commission</th>
                  </tr>
                </thead>
                <tbody>
                  {tiers.map((t) => (
                    <tr key={t.id} className="border-t border-slate-50 dark:border-slate-700/50">
                      <td className="px-5 py-2.5 tabular-nums text-slate-700 dark:text-slate-300">
                        ${Number(t.minAmount).toLocaleString()} – ${Number(t.maxAmount).toLocaleString()}
                      </td>
                      <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                        {t.commissionType === "FLAT"
                          ? `$${Number(t.commissionFlatAmount)}`
                          : `${Number(t.commissionPercent)}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tiers.length === 0 && (
              <p className="px-5 py-4 text-xs text-slate-500 dark:text-slate-400">
                Transfers to this branch are blocked until the admin sets a tariff.
              </p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}