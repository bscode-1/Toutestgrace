"use client";

import React from "react";
import { useLanguage } from "@/context/LanguageContext";

type Tx = {
  id: string;
  senderName: string;
  receiverName: string;
  amountSent: number;
  status: string;
  senderBranch: { name: string };
  receiverBranch: { name: string };
  createdAt: string;
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

const statusDot: Record<string, string> = {
  PENDING: "bg-amber-500",
  PARTIAL: "bg-sky-500",
  COMPLETED: "bg-emerald-600",
  REFUNDED: "bg-red-500",
};

export default function RecentTransactions({ transactions }: { transactions: Tx[] }) {
  const { t, language } = useLanguage();
  const locale = language === "fr" ? "fr-FR" : "en-US";

  const statusLabel = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return t("dashPaidOut");
      case "PARTIAL":
        return t("statusPartial");
      case "REFUNDED":
        return t("dashRefunded");
      default:
        return t("dashWaiting");
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
      <div className="flex items-baseline justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
        <h2 className="text-sm">{t("recentTitle")}</h2>
        <a
          href="/admin/transactions"
          className="text-sm text-brand hover:underline dark:text-emerald-400"
        >
          {t("recentViewAll")}
        </a>
      </div>

      {transactions.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("recentEmpty")}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="px-4 py-2 text-left font-normal">{t("recentDate")}</th>
                <th className="px-4 py-2 text-left font-normal">{t("recentSender")}</th>
                <th className="px-4 py-2 text-left font-normal">{t("recentReceiver")}</th>
                <th className="px-4 py-2 text-right font-normal">{t("dashColAmount")}</th>
                <th className="px-4 py-2 text-left font-normal">{t("dashColStatus")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-500 dark:text-slate-400">
                    {new Date(tx.createdAt).toLocaleDateString(locale, {
                      day: "numeric",
                      month: "short",
                    })}
                  </td>
                  <td className="px-4 py-2.5">
                    <p>{tx.senderName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{tx.senderBranch.name}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <p>{tx.receiverName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{tx.receiverBranch.name}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right text-slate-900 dark:text-white">
                    {money.format(Number(tx.amountSent))}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span
                      className={`mr-2.5 inline-block h-2 w-2 rounded-full ${statusDot[tx.status] ?? statusDot.PENDING}`}
                    />
                    {statusLabel(tx.status)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}