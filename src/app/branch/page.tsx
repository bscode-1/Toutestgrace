"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, getUser } from "@/lib/client-auth";
import { useLanguage } from "@/context/LanguageContext";

type BranchInfo = {
  id: string;
  name: string;
  status: string;
  location: string | null;
  manager: { name: string } | null;
  currency: { symbol: string } | null;
};

type Summary = {
  totalSent: { count: number; amount: number };
  totalReceived: { count: number; amount: number };
  pending: { count: number; amount: number };
};

type Tx = {
  id: string;
  senderName: string;
  receiverName: string;
  amountSent: number;
  status: string;
  createdAt: string;
  senderBranch: { name: string };
  receiverBranch: { name: string };
};

const statusDot: Record<string, string> = {
  PENDING: "bg-amber-500",
  PARTIAL: "bg-amber-500",
  COMPLETED: "bg-emerald-600",
  REFUNDED: "bg-red-500",
};

export default function BranchDashboardPage() {
  const { t, language } = useLanguage();
  const [branchInfo, setBranchInfo] = useState<BranchInfo | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isTeller, setIsTeller] = useState(false);

  const locale = language === "fr" ? "fr-FR" : "en-US";

  useEffect(() => {
    async function load() {
      try {
        const role = getUser()?.role;
        setIsTeller(role === "TELLER");

        const [meRes, summaryRes, txRes] = await Promise.all([
          apiFetch("/api/branch/me"),
          apiFetch("/api/dashboard/summary"),
          apiFetch("/api/transactions?limit=6"),
        ]);

        if (meRes.ok) {
          const data = await meRes.json();
          setBranchInfo(data.branch);
          setBalance(data.balance);
        }
        if (role === "TELLER") {
          const walletRes = await apiFetch("/api/tellers/me/ledger");
          if (walletRes.ok) setBalance(Number((await walletRes.json()).balance ?? 0));
        }
        if (summaryRes.ok) setSummary(await summaryRes.json());
        if (txRes.ok) setTransactions((await txRes.json()).transactions);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <p className="text-sm text-slate-500">{t("dashLoading")}</p>;
  if (error) return <p className="text-sm text-red-600">{t("dashLoadFailed")}</p>;

  const currencySymbol = branchInfo?.currency?.symbol || "$";
  const money = (n: number) =>
    `${currencySymbol}${Number(n).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const statusLabel: Record<string, string> = {
    PENDING: t("dashWaiting"),
    PARTIAL: t("statusPartial"),
    COMPLETED: t("dashPaidOut"),
    REFUNDED: t("dashRefunded"),
  };

  const quickActions = [
    { label: t("newTransfer"), href: "/branch/new-transfer", icon: "fa-paper-plane" },
    { label: t("completePickup"), href: "/branch/complete", icon: "fa-hand-holding-dollar" },
    { label: t("refund"), href: "/branch/refund", icon: "fa-rotate-left" },
  ];

  const panel = "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded";

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
            {branchInfo?.name || t("myBranch")}
          </h1>
          {branchInfo && (
            <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  branchInfo.status === "ACTIVE" ? "bg-emerald-600" : "bg-slate-400"
                }`}
              />
              {branchInfo.status === "ACTIVE" ? t("branchStatusActive") : t("branchStatusInactive")}
            </span>
          )}
        </div>
        {branchInfo?.location && (
          <p className="text-sm text-slate-500 dark:text-slate-400">{branchInfo.location}</p>
        )}
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {quickActions.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className={`${panel} card-hover flex items-center gap-3 px-4 py-3`}
          >
            <span className="w-8 h-8 rounded bg-slate-100 dark:bg-slate-700 text-brand dark:text-teal-300 flex items-center justify-center shrink-0">
              <i className={`fa-solid ${a.icon} text-sm`} />
            </span>
            <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{a.label}</span>
          </Link>
        ))}
      </div>

      {/* Figures band */}
      <div className="bg-brand text-white rounded p-5 mb-6 grid grid-cols-2 lg:grid-cols-4 gap-y-5">
        <div className="col-span-2 lg:col-span-1">
          <p className="text-xs text-white/70 mb-1">{isTeller ? t("myWallet") : t("branchBalance")}</p>
          <p className="text-3xl font-semibold">{balance !== null ? money(balance) : "—"}</p>
        </div>
        <div className="lg:border-l lg:border-white/20 lg:pl-5">
          <p className="text-xs text-white/70 mb-1">{t("sentToday")}</p>
          <p className="text-xl font-semibold">{summary ? summary.totalSent.count : "—"}</p>
        </div>
        <div className="lg:border-l lg:border-white/20 lg:pl-5">
          <p className="text-xs text-white/70 mb-1">{t("receivedToday")}</p>
          <p className="text-xl font-semibold">{summary ? summary.totalReceived.count : "—"}</p>
        </div>
        <div className="lg:border-l lg:border-white/20 lg:pl-5 col-span-2 lg:col-span-1">
          <p className="text-xs text-white/70 mb-1">{t("pending")}</p>
          <p className="text-xl font-semibold text-amber-300">{summary ? summary.pending.count : "—"}</p>
        </div>
      </div>

      {/* Recent transactions */}
      <div className={`${panel} overflow-hidden`}>
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t("recentActivity")}</h3>
          <Link
            href="/branch/transactions"
            className="text-xs text-brand dark:text-teal-300 hover:underline"
          >
            {t("recentViewAll")}
          </Link>
        </div>

        {transactions.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 p-5">{t("recentEmpty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                  <th className="px-5 py-2 font-medium">{t("recentDate")}</th>
                  <th className="px-5 py-2 font-medium">{t("recentSender")}</th>
                  <th className="px-5 py-2 font-medium">{t("recentReceiver")}</th>
                  <th className="px-5 py-2 font-medium text-right">{t("dashColAmount")}</th>
                  <th className="px-5 py-2 font-medium">{t("dashColStatus")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-5 py-2.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(tx.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}
                    </td>
                    <td className="px-5 py-2.5">
                      <p className="text-slate-900 dark:text-white">{tx.senderName}</p>
                      <p className="text-xs text-slate-400">{tx.senderBranch.name}</p>
                    </td>
                    <td className="px-5 py-2.5">
                      <p className="text-slate-900 dark:text-white">{tx.receiverName}</p>
                      <p className="text-xs text-slate-400">{tx.receiverBranch.name}</p>
                    </td>
                    <td className="px-5 py-2.5 text-right font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {money(tx.amountSent)}
                    </td>
                    <td className="px-5 py-2.5 whitespace-nowrap">
                      <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <span className={`w-1.5 h-1.5 rounded-full ${statusDot[tx.status] ?? "bg-slate-400"}`} />
                        {statusLabel[tx.status] ?? tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}