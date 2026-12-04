"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-auth";

type Row = {
  id: string;
  name: string;
  given: number;
  returned: number;
  distributed: number;
  charges: number;
  balance: number;
};
type Totals = Omit<Row, "id" | "name">;

const fmt = (n: number) =>
  `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function PartnersSummary() {
  const [rows, setRows] = useState<Row[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(true);

  useEffect(() => {
    apiFetch("/api/partners/summary")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          setAllowed(false);
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        setRows(data.rows);
        setTotals(data.totals);
      })
      .finally(() => setLoading(false));
  }, []);

  // Users without partner access simply don't see this section
  if (!allowed) return null;
  if (loading) return <p className="text-sm text-slate-500 mb-6">Loading partners summary...</p>;
  if (!totals) return null;

  return (
    <div className="mb-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-5 shadow-sm card-hover">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-2">Total given by partners</p>
          <p className="text-xl font-bold text-green-600 dark:text-green-400">{fmt(totals.given)}</p>
          {totals.returned > 0 && (
            <p className="text-xs text-slate-400 mt-1">+ {fmt(totals.returned)} returned by branches</p>
          )}
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-5 shadow-sm card-hover">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-2">Total distributed</p>
          <p className="text-xl font-bold text-rose-600 dark:text-rose-400">{fmt(totals.distributed)}</p>
        </div>
        <div className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl p-5 text-white shadow-lg">
          <p className="text-xs text-white/70 uppercase tracking-wide mb-2">Charges collected</p>
          <p className="text-2xl font-bold">{fmt(totals.charges)}</p>
          <p className="text-xs text-white/70 mt-1">Kept by us, apart from partner funds</p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-5 shadow-sm card-hover">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-2">Partners&apos; balance</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white">{fmt(totals.balance)}</p>
          <p className="text-xs text-slate-400 mt-1">Left after distributions and charges</p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm overflow-hidden card-hover">
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-700">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Partners</h3>
        </div>
        {rows.length === 0 ? (
          <p className="text-sm text-slate-400 p-5">No partners yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-700 text-left text-xs text-slate-400 uppercase tracking-wide">
                  <th className="px-5 py-3 font-medium">Partner</th>
                  <th className="px-5 py-3 font-medium text-right">Given</th>
                  <th className="px-5 py-3 font-medium text-right">Returned</th>
                  <th className="px-5 py-3 font-medium text-right">Distributed</th>
                  <th className="px-5 py-3 font-medium text-right">Charges</th>
                  <th className="px-5 py-3 font-medium text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    className="border-b border-slate-50 dark:border-slate-700/50 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors"
                  >
                    <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-white">
                      <a href={`/admin/partners/${r.id}`} className="hover:underline">
                        {r.name}
                      </a>
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums text-green-600 dark:text-green-400">
                      {fmt(r.given)}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums text-slate-500 dark:text-slate-400">
                      {r.returned ? fmt(r.returned) : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums text-rose-600 dark:text-rose-400">
                      {fmt(r.distributed)}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                      {fmt(r.charges)}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                      {fmt(r.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 dark:bg-slate-900/30">
                  <td className="px-5 py-3 font-semibold text-slate-700 dark:text-slate-200">Total</td>
                  <td className="px-5 py-3 text-right tabular-nums font-bold">{fmt(totals.given)}</td>
                  <td className="px-5 py-3 text-right tabular-nums font-bold">{fmt(totals.returned)}</td>
                  <td className="px-5 py-3 text-right tabular-nums font-bold">{fmt(totals.distributed)}</td>
                  <td className="px-5 py-3 text-right tabular-nums font-bold">{fmt(totals.charges)}</td>
                  <td className="px-5 py-3 text-right tabular-nums font-bold">{fmt(totals.balance)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}