"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-auth";
import VolumeTrendChart from "@/components/VolumeTrendChart";
import RecentTransactions from "@/components/RecentTransactions";
import { useLanguage } from "@/context/LanguageContext";

type Figure = { count: number; amount: number };

type Summary = {
  totalSent: Figure;
  totalReceived: Figure;
  pending: Figure;
  completed: Figure;
  refunded: Figure;
};

type TrendDay = { label: string; sent: number; completed: number };

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default function AdminDashboardPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [trend, setTrend] = useState<TrendDay[]>([]);
  const [transactions, setTransactions] = useState([]);
  const [branchCount, setBranchCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLanguage();

  useEffect(() => {
    async function load() {
      try {
        const [summaryRes, trendRes, txRes, branchesRes] = await Promise.all([
          apiFetch("/api/dashboard/summary"),
          apiFetch("/api/dashboard/trend"),
          apiFetch("/api/transactions?limit=6"),
          apiFetch("/api/branches"),
        ]);

        if (!summaryRes.ok) {
          setError(t("dashLoadFailed"));
          return;
        }
        setSummary(await summaryRes.json());
        if (trendRes.ok) setTrend((await trendRes.json()).days);
        if (txRes.ok) setTransactions((await txRes.json()).transactions);
        if (branchesRes.ok) {
          const data = await branchesRes.json();
          setBranchCount(data.branches?.length ?? null);
        }
      } catch {
        setError(t("dashLoadFailed"));
      } finally {
        setLoading(false);
      }
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <p className="p-4 text-sm text-slate-500">{t("dashLoading")}</p>;
  if (error) return <p className="p-4 text-sm text-red-600">{error}</p>;
  if (!summary) return null;

    const rows = [
    { label: t("dashSent"), dot: "bg-slate-400", ...summary.totalSent },
    { label: t("dashReceived"), dot: "bg-slate-400", ...summary.totalReceived },
    { label: t("dashWaiting"), dot: "bg-amber-500", ...summary.pending },
    { label: t("dashPaidOut"), dot: "bg-emerald-600", ...summary.completed },
    { label: t("dashRefunded"), dot: "bg-red-500", ...summary.refunded },
  ];

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl text-slate-900 dark:text-white">{t("dashboard")}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dashSubtitle")}</p>
      </div>

      <section className="mb-5 rounded-xl bg-brand px-6 py-5 text-white">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
          <div>
            <p className="text-sm text-white/70">{t("dashWaiting")}</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">
              {money.format(summary.pending.amount)}
            </p>
            <p className="mt-1 text-sm text-white/70">
              {summary.pending.count} {t("dashColTransfers").toLowerCase()}
            </p>
          </div>
          <dl className="flex gap-10 text-sm">
            <div>
              <dt className="text-white/70">{t("dashPaidOut")}</dt>
              <dd className="mt-1 text-lg">{money.format(summary.completed.amount)}</dd>
            </div>
            <div>
              <dt className="text-white/70">{t("branches")}</dt>
              <dd className="mt-1 text-lg">{branchCount ?? "—"}</dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <VolumeTrendChart days={trend} />
        </div>

        <section className="self-start rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
          <h2 className="border-b border-slate-200 px-4 py-3 text-sm dark:border-slate-700">
            {t("dashLedgerTitle")}
          </h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="px-4 py-2 text-left font-normal">{t("dashColStatus")}</th>
                <th className="px-2 py-2 text-right font-normal">{t("dashColTransfers")}</th>
                <th className="px-4 py-2 text-right font-normal">{t("dashColAmount")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {rows.map((r) => (
                <tr key={r.label}>
                  <td className="px-4 py-2.5">
                    <span className={`mr-2.5 inline-block h-2 w-2 rounded-full ${r.dot}`} />
                    {r.label}
                  </td>
                  <td className="px-2 py-2.5 text-right">{r.count}</td>
                  <td className="px-4 py-2.5 text-right text-slate-900 dark:text-white">
                    {money.format(r.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <RecentTransactions transactions={transactions} />
    </div>
  );
}