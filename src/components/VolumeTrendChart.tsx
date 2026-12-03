"use client";

import React from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  TooltipItem,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { useLanguage } from "@/context/LanguageContext";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

type Day = { label: string; sent: number; completed: number };

const FONT = "IBM Plex Sans";

export default function VolumeTrendChart({ days }: { days: Day[] }) {
  const { t } = useLanguage();

  const chartData = {
    labels: days.map((d) => d.label),
    datasets: [
      {
        label: t("dashSent"),
        data: days.map((d) => d.sent),
        borderColor: "#1f7a66",
        backgroundColor: "#1f7a66",
        borderWidth: 2,
        tension: 0.25,
        pointRadius: 3,
        pointHoverRadius: 5,
      },
      {
        label: t("dashPaidOut"),
        data: days.map((d) => d.completed),
        borderColor: "#939b96",
        backgroundColor: "#939b96",
        borderWidth: 2,
        borderDash: [4, 4] as number[],
        tension: 0.25,
        pointRadius: 3,
        pointHoverRadius: 5,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top" as const,
        align: "end" as const,
        labels: {
          usePointStyle: true,
          pointStyle: "line" as const,
          padding: 16,
          font: { size: 12, family: FONT },
        },
      },
      tooltip: {
        backgroundColor: "#171c19",
        titleFont: { size: 12, family: FONT },
        bodyFont: { size: 12, family: FONT },
        padding: 10,
        cornerRadius: 4,
        callbacks: {
          label: (ctx: TooltipItem<"line">) =>
            `${ctx.dataset.label || ""}: $${(ctx.parsed.y ?? 0).toLocaleString()}`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: "rgba(148,163,184,0.15)" },
        border: { display: false },
        ticks: {
          callback: (val: string | number) => "$" + Number(val).toLocaleString(),
          font: { size: 11, family: FONT },
        },
      },
      x: {
        grid: { display: false },
        ticks: { font: { size: 11, family: FONT } },
      },
    },
    interaction: { intersect: false, mode: "index" as const },
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
      <div className="flex items-baseline justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
        <h2 className="text-sm">{t("chartTitle")}</h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">{t("chartRange")}</span>
      </div>
      <div className="h-52 p-4 lg:h-60">
        <Line data={chartData} options={options} />
      </div>
    </section>
  );
}