"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/client-auth";
import { useLanguage } from "@/context/LanguageContext";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import { todayLocal } from "@/lib/entry-date";
import autoTable from "jspdf-autotable";
import { EditRecordModal, HistoryModal, FieldConfig } from "@/components/partners/EditRecordModals";

type Allocation = { branchName: string; amount: number; charge?: number; distributedAt: string; note: string | null };

type LedgerEntry = {
  id: string;
  type: "CASH_IN" | "CASH_OUT";
  date: string;
  cashIn: number;
  cashOut: number;
  runningBalance: number;
  code?: string;
  commodityName?: string;
  description?: string;
  recordedByName?: string;
  remainingBalance?: number;
  allocations?: Allocation[];
  branchName?: string;
  note?: string;
  source?: string;
  branchId?: string;
  fundSourceId?: string;
  charge?: number;
  chargeType?: string;
  chargeValue?: number | null;
};

type AvailableSource = { id: string; code: string; commodityName: string; remaining: number };

type PartnerBalance = {
  partner: { id: string; name: string; email: string };
  balance: number;
  totalCashIn: number;
  totalCashOut: number;
  ledger: LedgerEntry[];
  availableSources: AvailableSource[];
  totalCharges?: number;
};

type BranchOption = { id: string; name: string };

// reads role from the token (SUPER_ADMIN bypasses the permission check)
function getTokenRole(): string | null {
  try {
    const token = localStorage.getItem("token");
    if (!token) return null;
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.role ?? null;
  } catch {
    return null;
  }
}

const labelCls = "block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5";
const inputCls =
  "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500";

// Right-hand side panel used for the Cash In / Cash Out forms
function Drawer({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <aside className="absolute right-0 top-0 h-full w-full max-w-md bg-white dark:bg-slate-800 shadow-xl overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        {children}
      </aside>
    </div>
  );
}

type SortDir = "asc" | "desc";
type CycleSortKey = "code" | "date" | "description" | "cashIn" | "cashOut" | "charge" | "balance" | "cycle";
type TxSortKey = "date" | "branch" | "issuedBy" | "amount" | "charge";

function sortRows<T>(rows: T[], get: (r: T) => string | number, dir: SortDir): T[] {
  return [...rows].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    const c =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
    return dir === "asc" ? c : -c;
  });
}

// column header: click to sort, click again to flip the direction
function SortTh<K extends string>({
  label, k, sort, onSort, align = "left",
}: {
  label: string;
  k: K;
  sort: { key: K; dir: SortDir };
  onSort: (k: K) => void;
  align?: "left" | "right" | "center";
}) {
  const active = sort.key === k;
  const alignCls = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  return (
    <th
      className={`px-4 py-2.5 font-medium ${alignCls}`}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        className={`inline-flex items-center gap-1.5 uppercase tracking-wide transition-colors hover:text-slate-600 dark:hover:text-slate-200 ${
          active ? "text-slate-700 dark:text-slate-100" : ""
        }`}
      >
        {label}
        <i
          className={`fa-solid ${
            active ? (sort.dir === "asc" ? "fa-sort-up" : "fa-sort-down") : "fa-sort opacity-40"
          } text-[10px]`}
        />
      </button>
    </th>
  );
}

export default function PartnerDetailPage() {
  const { partnerId } = useParams() as { partnerId: string };
  const [data, setData] = useState<PartnerBalance | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showFundForm, setShowFundForm] = useState(false);
  const [commodityName, setCommodityName] = useState("");
  const [cashValue, setCashValue] = useState("");
  const [fundDescription, setFundDescription] = useState("");
  const [fundSubmitting, setFundSubmitting] = useState(false);
  const [fundError, setFundError] = useState<string | null>(null);
  const [fundDate, setFundDate] = useState(todayLocal());

  const [showDistForm, setShowDistForm] = useState(false);
  const [fundSourceId, setFundSourceId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [distAmount, setDistAmount] = useState("");
  const [distNote, setDistNote] = useState("");
  const [distDate, setDistDate] = useState(todayLocal());

  const [chargeType, setChargeType] = useState<"NONE" | "PERCENTAGE" | "FLAT">("NONE");
  const [chargeValue, setChargeValue] = useState("");
  const [distSubmitting, setDistSubmitting] = useState(false);
  const [distError, setDistError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [editRow, setEditRow] = useState<LedgerEntry | null>(null);
  const [historyRow, setHistoryRow] = useState<LedgerEntry | null>(null);
  const [canManage, setCanManage] = useState(false);

    const [cycleSort, setCycleSort] = useState<{ key: CycleSortKey; dir: SortDir }>({ key: "date", dir: "desc" });
  const [txSort, setTxSort] = useState<{ key: TxSortKey; dir: SortDir }>({ key: "date", dir: "desc" });

  const toggleCycleSort = (key: CycleSortKey) =>
    setCycleSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  const toggleTxSort = (key: TxSortKey) =>
    setTxSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  // false = Cash-in history tab, true = Branch transactions tab
  const [showAllTx, setShowAllTx] = useState(false);
  const [txBranchFilter, setTxBranchFilter] = useState("");
  const [txFrom, setTxFrom] = useState("");
  const [txTo, setTxTo] = useState("");

  const { t } = useLanguage();


  // translation with a fallback, so new keys don't break before they're added to translations.ts
  const tr = (key: string, fallback: string) => {
    const v = (t as any)(key);
    return v && v !== key ? (v as string) : fallback;
  };

  useEffect(() => {
    async function checkPermission() {
      if (getTokenRole() === "SUPER_ADMIN") {
        setCanManage(true);
        return;
      }
      try {
        const res = await apiFetch("/api/permissions/me");
        if (!res.ok) return;
        const json = await res.json();
        const list: string[] = Array.isArray(json) ? json : json.permissions ?? [];
        setCanManage(list.includes("MANAGE_PARTNERS"));
      } catch {
        setCanManage(false);
      }
    }
    checkPermission();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const [balRes, branchRes] = await Promise.all([
        apiFetch(`/api/partners/${partnerId}/balance`),
        apiFetch("/api/branches"),
      ]);
      if (!balRes.ok) throw new Error("Failed to load partner data");
      const json: PartnerBalance = await balRes.json();
      setData(json);
      const firstCashIn = json.ledger.find((e) => e.type === "CASH_IN");
      setSelectedId(firstCashIn?.id ?? null);
      if (branchRes.ok) setBranches((await branchRes.json()).branches);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { if (partnerId) load(); }, [partnerId]);

  async function handleFundSource(e: React.FormEvent) {
    e.preventDefault();
    setFundError(null);
    setFundSubmitting(true);
    try {
      const res = await apiFetch("/api/fund-sources", {
        method: "POST",
        body: JSON.stringify({
          partnerId,
          commodityName,
          cashValue: Number(cashValue),
          description: fundDescription || undefined,
          entryDate: fundDate,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error?.formErrors?.[0] || d.error || "Failed to record fund source");
      setCommodityName(""); setCashValue(""); setFundDescription(""); setFundDate(todayLocal());
      setShowFundForm(false);
      await load();
    } catch (err) {
      setFundError((err as Error).message);
    } finally {
      setFundSubmitting(false);
    }
  }

  async function handleDistribution(e: React.FormEvent) {
    e.preventDefault();
    setDistError(null);

    const source = data?.availableSources.find((s) => s.id === fundSourceId);
    if (!source) {
      setDistError("Select which cash-in this distribution comes from.");
      return;
    }
    const totalTaken = Number(distAmount) + chargeFor(Number(distAmount));
    if (totalTaken > source.remaining + 0.005) {
      setDistError(`Amount plus charge (${fmt(totalTaken)}) exceeds the remaining balance of ${source.code} (${fmt(source.remaining)}).`);
      return;
    }

    setDistSubmitting(true);
    try {
      const res = await apiFetch("/api/partner-distributions", {
        method: "POST",
        body: JSON.stringify({
          partnerId,
          entryDate: distDate,
          fundSourceId,
          branchId,
          amount: Number(distAmount),
          note: distNote || undefined,
          chargeType,
          chargeValue: chargeType === "NONE" ? undefined : Number(chargeValue),
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error?.formErrors?.[0] || d.error || "Failed to record distribution");
      setFundSourceId(""); setBranchId(""); setDistAmount(""); setDistNote("");
      setChargeType("NONE"); setChargeValue(""); setDistDate(todayLocal());
      setShowDistForm(false);
      await load();
    } catch (err) {
      setDistError((err as Error).message);
    } finally {
      setDistSubmitting(false);
    }
  }

  function fmt(n: number) {
    return `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
  }

  function chargeFor(amount: number) {
    const v = Number(chargeValue);
    if (chargeType === "NONE" || !v || v < 0) return 0;
    if (chargeType === "PERCENTAGE") return Math.round(amount * (Math.min(v, 100) / 100) * 100) / 100;
    return Math.round(v * 100) / 100;
  }

  function fmtDate(d: string) {
    return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  const isFund = (r: LedgerEntry) => r.type === "CASH_IN";
  const toDateInput = (d: string) => new Date(d).toISOString().slice(0, 10);
  const isEditable = (r: LedgerEntry) => r.source !== "CAPITAL_RETURN";

  // ---- Cycle-based Cash In History (one row per fund-source cycle) ----
  const cycles = useMemo(() => {
    if (!data) return [];
    return data.ledger
      .filter((e) => e.type === "CASH_IN")
      .map((e) => {
        const remaining = e.remainingBalance ?? e.cashIn;
        const charge = (e.allocations ?? []).reduce((sum, a) => sum + (a.charge ?? 0), 0);
        // Cash Out = what the branches received; the charge gets its own column
        const distributed = Math.max(0, e.cashIn - remaining - charge);
        const complete = remaining === 0;
        return { ...e, remaining, charge, distributed, complete };
      });
  }, [data]);

  // ---- All Branch Transactions (every CASH_OUT entry, filterable) ----
  const cashOutEntries = useMemo(() => {
    if (!data) return [];
    return data.ledger.filter((e) => e.type === "CASH_OUT");
  }, [data]);

  const filteredCashOut = useMemo(() => {
    return cashOutEntries.filter((e) => {
      if (txBranchFilter && e.branchName !== txBranchFilter) return false;
      const d = new Date(e.date).getTime();
      if (txFrom && d < new Date(txFrom).getTime()) return false;
      if (txTo && d > new Date(txTo).getTime() + 24 * 60 * 60 * 1000 - 1) return false;
      return true;
    });
  }, [cashOutEntries, txBranchFilter, txFrom, txTo]);

  const filteredTotal = useMemo(
    () => filteredCashOut.reduce((sum, e) => sum + (e.cashOut || 0), 0),
    [filteredCashOut]
  );
  const filteredCharges = useMemo(
    () => filteredCashOut.reduce((sum, e) => sum + (e.charge || 0), 0),
    [filteredCashOut]
  );

    const sortedCycles = useMemo(() => {
    const get: Record<CycleSortKey, (r: (typeof cycles)[number]) => string | number> = {
      code: (r) => r.code ?? "",
      date: (r) => new Date(r.date).getTime(),
      description: (r) => r.commodityName ?? "",
      cashIn: (r) => r.cashIn,
      cashOut: (r) => r.distributed,
      charge: (r) => r.charge,
      balance: (r) => r.remaining,
      cycle: (r) => (r.complete ? 1 : 0),
    };
    return sortRows(cycles, get[cycleSort.key], cycleSort.dir);
  }, [cycles, cycleSort]);

  const sortedCashOut = useMemo(() => {
    const get: Record<TxSortKey, (r: LedgerEntry) => string | number> = {
      date: (r) => new Date(r.date).getTime(),
      branch: (r) => r.branchName ?? "",
      issuedBy: (r) => r.recordedByName ?? "",
      amount: (r) => r.cashOut,
      charge: (r) => r.charge ?? 0,
    };
    return sortRows(filteredCashOut, get[txSort.key], txSort.dir);
  }, [filteredCashOut, txSort]);

  function exportExcel() {
    if (!data) return;
    const rows = sortedCycles.map((e) => ({
      Code: e.code,
      Date: fmtDate(e.date),
      Description: [e.commodityName, e.description].filter(Boolean).join(" - "),
      "Cash In": e.cashIn || "",
      "Cash Out": e.distributed || "",
      Charge: e.charge || "",
      Balance: e.remaining,
      Status: e.complete ? "Completed" : "Pending",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ledger");
    XLSX.writeFile(wb, `${data.partner.name.replace(/\s+/g, "_")}_ledger.xlsx`);
  }

  function exportPdf() {
    if (!data) return;
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(`${data.partner.name} — Cash Ledger`, 14, 16);
    doc.setFontSize(10);
    doc.text(`Balance: ${fmt(data.balance)}  |  Total In: ${fmt(data.totalCashIn)}  |  Total Out: ${fmt(data.totalCashOut)}`, 14, 23);

        autoTable(doc, {
      startY: 28,
      head: [["Code", "Date", "Description", "Cash In", "Cash Out", "Charge", "Balance", "Status"]],
      body: sortedCycles.map((e) => [
        e.code ?? "",
        fmtDate(e.date),
        [e.commodityName, e.description].filter(Boolean).join(" - "),
        e.cashIn ? fmt(e.cashIn) : "—",
        e.distributed ? fmt(e.distributed) : "—",
        e.charge ? fmt(e.charge) : "—",
        fmt(e.remaining),
        e.complete ? "Completed" : "Pending",
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [37, 99, 235] },
    });

    doc.save(`${data.partner.name.replace(/\s+/g, "_")}_ledger.pdf`);
  }

  function exportAllTxExcel() {
    if (!data) return;
    const rows = sortedCashOut.map((e) => ({
      Date: fmtDate(e.date),
      Branch: e.branchName ?? "",
      "Issued By": e.recordedByName ?? "",
      Amount: e.cashOut,
    }));
    rows.push({ Date: "", Branch: "", "Issued By": "Total", Amount: filteredTotal } as any);
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Branch Transactions");
    XLSX.writeFile(wb, `${data.partner.name.replace(/\s+/g, "_")}_branch_transactions.xlsx`);
  }

  function exportAllTxPdf() {
    if (!data) return;
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(`${data.partner.name} — Branch Transactions`, 14, 16);

    autoTable(doc, {
      startY: 22,
      head: [["Date", "Branch", "Issued By", "Amount"]],
      body: [
        ...sortedCashOut.map((e) => [
          fmtDate(e.date),
          e.branchName ?? "—",
          e.recordedByName ?? "—",
          fmt(e.cashOut),
        ]),
        ["", "", "Total", fmt(filteredTotal)],
      ],
      styles: { fontSize: 8 },
      headStyles: { fillColor: [37, 99, 235] },
      didParseCell: (hookData) => {
        if (hookData.row.index === filteredCashOut.length) {
          hookData.cell.styles.fontStyle = "bold";
        }
      },
    });

    doc.save(`${data.partner.name.replace(/\s+/g, "_")}_branch_transactions.pdf`);
  }

  if (loading) return <p className="text-sm text-slate-500">{t("loadingPartner")}...</p>;
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!data) return null;

  const selectedSource = data.availableSources.find((s) => s.id === fundSourceId);

  // modal field configs (depend on loaded data)
  const partnerCashIns = data.ledger.filter((e) => e.type === "CASH_IN" && isEditable(e));

const fundFields: FieldConfig[] = [
  { key: "commodityName", label: "Commodity", type: "text", full: true },
  { key: "cashValue", label: "Cash value", type: "number", prefix: "$" },
  { key: "entryDate", label: "Date", type: "date" },
];

const distFields: FieldConfig[] = [
  { key: "amount", label: "Amount", type: "number", prefix: "$" },
  { key: "entryDate", label: "Date", type: "date" },
  { key: "branchId", label: "Branch", type: "select",
    options: branches.map((b) => ({ value: b.id, label: b.name })) },
  { key: "fundSourceId", label: "Cash-in source", type: "select",
    options: partnerCashIns.map((f) => ({ value: f.id, label: f.code ?? f.id })) },
  { key: "chargeType", label: "Charge type", type: "select",
    options: [
      { value: "NONE", label: "No charge" },
      { value: "PERCENTAGE", label: "Percentage" },
      { value: "FLAT", label: "Flat amount" },
    ] },
  { key: "chargeValue", label: "Charge value", type: "number",
    showIf: (f) => !!f.chargeType && f.chargeType !== "NONE" },
  { key: "notes", label: "Notes", type: "text", full: true },
];

  const renderActions = (row: LedgerEntry) => {
    if (!isEditable(row)) return null;
    return (
      <div className="flex gap-3 justify-center" onClick={(ev) => ev.stopPropagation()}>
        {canManage && (
          <button title="Edit" onClick={() => setEditRow(row)} className="text-slate-400 hover:text-blue-600 transition-colors">
            <i className="fa-solid fa-pen-to-square" />
          </button>
        )}
        <button title="History" onClick={() => setHistoryRow(row)} className="text-slate-400 hover:text-blue-600 transition-colors">
          <i className="fa-solid fa-clock-rotate-left" />
        </button>
      </div>
    );
  };

  const exportBtnCls =
    "flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors";

  return (
    <div>
      {/* Breadcrumb + header */}
      <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
        <a href="/admin/partners" className="hover:underline">{t("partners")}</a>
        <i className="fa-solid fa-chevron-right text-[10px]" />
        <span>{data.partner.name}</span>
      </div>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">{data.partner.name}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{data.partner.email}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => { setShowFundForm(true); setShowDistForm(false); }}
            className="flex items-center gap-2 bg-green-600 text-white text-sm font-medium rounded-xl px-4 py-2.5 hover:opacity-90 transition-opacity"
          >
            <i className="fa-solid fa-arrow-down text-xs" />
            {t("cashIn")}
          </button>
          <button
            onClick={() => { setShowDistForm(true); setShowFundForm(false); }}
            className="flex items-center gap-2 bg-rose-600 text-white text-sm font-medium rounded-xl px-4 py-2.5 hover:opacity-90 transition-opacity"
          >
            <i className="fa-solid fa-arrow-up text-xs" />
            {t("cashOut")}
          </button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 md:grid-cols-[1.4fr_1fr_1fr_1fr] rounded-2xl overflow-hidden shadow-sm bg-white dark:bg-slate-800 mb-8">
        <div className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-6">
          <p className="text-xs text-white/70 uppercase tracking-wide mb-2">{t("currentBalance")}</p>
          <p className="text-3xl font-bold tabular-nums">{fmt(data.balance)}</p>
        </div>
        <div className="p-6 border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-700">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-2">{t("totalCashIn")}</p>
          <p className="text-xl font-bold text-green-600 dark:text-green-400 tabular-nums">{fmt(data.totalCashIn)}</p>
        </div>
        <div className="p-6 border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-700">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-2">{t("totalDistributed")}</p>
          <p className="text-xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">{fmt(data.totalCashOut)}</p>
        </div>
        <div className="p-6 border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-700">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-2">{tr("totalCharges", "Total charges")}</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">{fmt(data.totalCharges ?? 0)}</p>
        </div>
      </div>

      {/* Tabs + exports for the open tab */}
      <div className="flex items-end justify-between border-b border-slate-200 dark:border-slate-700 mb-4">
        <div className="flex gap-6">
          {[
            { value: false, label: t("cashInHistory") },
            { value: true, label: t("allBranchTransactions") },
          ].map((tab) => (
            <button
              key={String(tab.value)}
              onClick={() => setShowAllTx(tab.value)}
              className={`pb-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                showAllTx === tab.value
                  ? "border-blue-600 text-slate-900 dark:text-white"
                  : "border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2 pb-2">
          <button onClick={showAllTx ? exportAllTxExcel : exportExcel} className={exportBtnCls}>
            <i className="fa-solid fa-file-excel text-green-600" /> Excel
          </button>
          <button onClick={showAllTx ? exportAllTxPdf : exportPdf} className={exportBtnCls}>
            <i className="fa-solid fa-file-pdf text-red-600" /> PDF
          </button>
        </div>
      </div>

      {showAllTx ? (
        /* ---- Branch transactions tab ---- */
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex flex-wrap items-center gap-2">
            <select value={txBranchFilter} onChange={(e) => setTxBranchFilter(e.target.value)} className="text-sm rounded-lg border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-slate-700 dark:text-white px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">{t("allBranchesLower")}</option>
              {branches.map((b) => (<option key={b.id} value={b.name}>{b.name}</option>))}
            </select>
            <input type="date" value={txFrom} onChange={(e) => setTxFrom(e.target.value)} className="text-sm rounded-lg border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-slate-700 dark:text-white px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            <span className="text-xs text-slate-400">to</span>
            <input type="date" value={txTo} onChange={(e) => setTxTo(e.target.value)} className="text-sm rounded-lg border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-slate-700 dark:text-white px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            {(txBranchFilter || txFrom || txTo) && (
              <button onClick={() => { setTxBranchFilter(""); setTxFrom(""); setTxTo(""); }} className="text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 px-2">
                {t("clear")}
              </button>
            )}
          </div>

          {filteredCashOut.length === 0 ? (
            <p className="text-sm text-slate-400 p-4">No transactions match this filter.</p>
          ) : (
            <div className="overflow-x-auto">
                           <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-700 text-left text-xs text-slate-400 uppercase tracking-wide">
                    <SortTh label={t("code")} k="code" sort={cycleSort} onSort={toggleCycleSort} />
                    <SortTh label={t("date")} k="date" sort={cycleSort} onSort={toggleCycleSort} />
                    <SortTh label={tr("description", "Description")} k="description" sort={cycleSort} onSort={toggleCycleSort} />
                    <SortTh label={t("cashInCol")} k="cashIn" sort={cycleSort} onSort={toggleCycleSort} align="right" />
                    <SortTh label={t("cashOutCol")} k="cashOut" sort={cycleSort} onSort={toggleCycleSort} align="right" />
                    <SortTh label={tr("charge", "Charge")} k="charge" sort={cycleSort} onSort={toggleCycleSort} align="right" />
                    <SortTh label={t("balance")} k="balance" sort={cycleSort} onSort={toggleCycleSort} align="right" />
                    <SortTh label={t("cycle")} k="cycle" sort={cycleSort} onSort={toggleCycleSort} align="center" />
                    <th className="px-4 py-2.5 font-medium text-center">{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedCycles.map((e) => {
                    const isSelected = e.id === selectedId;
                    return (
                      <Fragment key={e.id}>
                        <tr
                          onClick={() => setSelectedId(isSelected ? null : e.id)}
                          className={`border-b border-slate-50 dark:border-slate-700/50 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/40 ${isSelected ? "bg-blue-50 dark:bg-blue-900/20" : ""}`}
                        >
                          <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">{e.code}</td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{fmtDate(e.date)}</td>
                          <td className="px-4 py-3">
                            <div className="max-w-[240px]">
                              <p className="truncate text-slate-700 dark:text-slate-200">{e.commodityName ?? "—"}</p>
                              {e.description && <p className="truncate text-xs text-slate-400">{e.description}</p>}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-green-600 dark:text-green-400 tabular-nums">
                            {e.cashIn ? `+${fmt(e.cashIn)}` : "—"}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                            {e.distributed ? `-${fmt(e.distributed)}` : "—"}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                            {e.charge ? fmt(e.charge) : "—"}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                            {fmt(e.remaining)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {e.complete ? (
                              <i className="fa-solid fa-circle-check text-green-500" title={t("cycleComplete")} />
                            ) : (
                              <i className="fa-regular fa-clock text-slate-300 dark:text-slate-500" title={t("cycleInProgress")} />
                            )}
                          </td>
                          <td className="px-4 py-3">{renderActions(e)}</td>
                        </tr>

                        {isSelected && (
                          <tr className="bg-slate-50 dark:bg-slate-900/30 border-b border-slate-50 dark:border-slate-700/50">
                            <td colSpan={9} className="px-4 py-3">
                              {e.allocations && e.allocations.length > 0 ? (
                                <div className="max-w-xl divide-y divide-slate-100 dark:divide-slate-700/50">
                                  {e.allocations.map((a, i) => (
                                    <div key={i} className="flex items-center justify-between py-2">
                                      <div>
                                        <p className="text-sm font-medium text-slate-900 dark:text-white">{a.branchName}</p>
                                        <p className="text-xs text-slate-400">{a.note || fmtDate(a.distributedAt)}</p>
                                      </div>
                                      <p className="text-sm font-semibold text-rose-600 dark:text-rose-400 tabular-nums">-{fmt(a.amount)}</p>
                                    </div>
                                  ))}
                                  {e.remaining > 0 && (
                                    <div className="flex items-center justify-between py-2">
                                      <p className="text-sm text-slate-500 dark:text-slate-400">{t("undistributed")}</p>
                                      <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">{fmt(e.remaining)}</p>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <p className="text-sm text-slate-400">{t("noneDistributedYet")} {fmt(e.remaining)}</p>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* ---- Cash-in history tab: full width, selected row opens its cash-outs inline ---- */
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm overflow-hidden">
          {cycles.length === 0 ? (
            <p className="text-sm text-slate-400 p-4">{t("noActivityRecorded")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                 <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-700 text-left text-xs text-slate-400 uppercase tracking-wide">
                    <SortTh label={t("date")} k="date" sort={txSort} onSort={toggleTxSort} />
                    <SortTh label={t("branch")} k="branch" sort={txSort} onSort={toggleTxSort} />
                    <SortTh label={t("issuedBy")} k="issuedBy" sort={txSort} onSort={toggleTxSort} />
                    <SortTh label={t("amount")} k="amount" sort={txSort} onSort={toggleTxSort} align="right" />
                    <SortTh label={tr("charge", "Charge")} k="charge" sort={txSort} onSort={toggleTxSort} align="right" />
                    <th className="px-4 py-2.5 font-medium text-center">{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {cycles.map((e) => {
                    const isSelected = e.id === selectedId;
                    return (
                      <Fragment key={e.id}>
                        <tr
                          onClick={() => setSelectedId(isSelected ? null : e.id)}
                          className={`border-b border-slate-50 dark:border-slate-700/50 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/40 ${isSelected ? "bg-blue-50 dark:bg-blue-900/20" : ""}`}
                        >
                          <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">{e.code}</td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{fmtDate(e.date)}</td>
                          <td className="px-4 py-3 text-right font-medium text-green-600 dark:text-green-400 tabular-nums">
                            {e.cashIn ? `+${fmt(e.cashIn)}` : "—"}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                            {e.distributed ? `-${fmt(e.distributed)}` : "—"}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                            {fmt(e.remaining)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {e.complete ? (
                              <i className="fa-solid fa-circle-check text-green-500" title={t("cycleComplete")} />
                            ) : (
                              <i className="fa-regular fa-clock text-slate-300 dark:text-slate-500" title={t("cycleInProgress")} />
                            )}
                          </td>
                          <td className="px-4 py-3">{renderActions(e)}</td>
                        </tr>

                        {isSelected && (
                          <tr className="bg-slate-50 dark:bg-slate-900/30 border-b border-slate-50 dark:border-slate-700/50">
                            <td colSpan={7} className="px-4 py-3">
                              {e.allocations && e.allocations.length > 0 ? (
                                <div className="max-w-xl divide-y divide-slate-100 dark:divide-slate-700/50">
                                  {e.allocations.map((a, i) => (
                                    <div key={i} className="flex items-center justify-between py-2">
                                      <div>
                                        <p className="text-sm font-medium text-slate-900 dark:text-white">{a.branchName}</p>
                                        <p className="text-xs text-slate-400">{a.note || fmtDate(a.distributedAt)}</p>
                                      </div>
                                      <p className="text-sm font-semibold text-rose-600 dark:text-rose-400 tabular-nums">-{fmt(a.amount)}</p>
                                    </div>
                                  ))}
                                  {e.remaining > 0 && (
                                    <div className="flex items-center justify-between py-2">
                                      <p className="text-sm text-slate-500 dark:text-slate-400">{t("undistributed")}</p>
                                      <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">{fmt(e.remaining)}</p>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <p className="text-sm text-slate-400">{t("noneDistributedYet")} {fmt(e.remaining)}</p>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Cash In drawer */}
      <Drawer open={showFundForm} title={t("recordCashInTitle")} onClose={() => setShowFundForm(false)}>
        <form onSubmit={handleFundSource} className="space-y-4">
          {fundError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{fundError}</div>}
          <div>
            <label className={labelCls}>{t("date")}</label>
            <input type="date" required value={fundDate} max={todayLocal()} onChange={(e) => setFundDate(e.target.value || todayLocal())} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>{t("commodity")}</label>
            <input type="text" required value={commodityName} onChange={(e) => setCommodityName(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>{t("cashValue")}</label>
            <input type="number" required min="0.01" step="0.01" value={cashValue} onChange={(e) => setCashValue(e.target.value)} placeholder="0.00" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>{t("descriptionOptional")}</label>
            <input type="text" value={fundDescription} onChange={(e) => setFundDescription(e.target.value)} className={inputCls} />
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button type="submit" disabled={fundSubmitting} className="flex-1 bg-green-600 text-white text-sm font-medium rounded-xl py-2.5 hover:opacity-90 transition-opacity disabled:opacity-50">
              {fundSubmitting ? t("saving") : t("recordCashIn")}
            </button>
            <button type="button" onClick={() => setShowFundForm(false)} className="text-sm font-medium text-slate-500 dark:text-slate-400 px-3 hover:text-slate-700 dark:hover:text-slate-200">
              {t("cancel")}
            </button>
          </div>
        </form>
      </Drawer>

      {/* Cash Out drawer */}
      <Drawer open={showDistForm} title={t("recordCashOutTitle")} onClose={() => setShowDistForm(false)}>
        <form onSubmit={handleDistribution} className="space-y-4">
          {distError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{distError}</div>}
          <div>
            <label className={labelCls}>{t("cashInSource")}</label>
            <select required value={fundSourceId} onChange={(e) => setFundSourceId(e.target.value)} className={inputCls}>
              <option value="">{t("selectCashIn")}</option>
              {data.availableSources.map((s) => (
                <option key={s.id} value={s.id}>{s.code} · {s.commodityName} · {fmt(s.remaining)}</option>
              ))}
            </select>
            {selectedSource && (
              <p className="text-xs text-slate-400 mt-1">{t("remainingLabel")} {fmt(selectedSource.remaining)}</p>
            )}
          </div>
          <div>
            <label className={labelCls}>{t("branch")}</label>
            <select required value={branchId} onChange={(e) => setBranchId(e.target.value)} className={inputCls}>
              <option value="">{t("selectBranch")}</option>
              {branches.map((b) => (<option key={b.id} value={b.id}>{b.name}</option>))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{t("amountDollar")}</label>
              <input type="number" required min="0.01" step="0.01" max={selectedSource?.remaining} value={distAmount} onChange={(e) => setDistAmount(e.target.value)} placeholder="0.00" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{t("date")}</label>
              <input type="date" required value={distDate} max={todayLocal()} onChange={(e) => setDistDate(e.target.value || todayLocal())} className={inputCls} />
            </div>
          </div>
          <div>
            <label className={labelCls}>{t("noteOptionalShort")}</label>
            <input type="text" value={distNote} onChange={(e) => setDistNote(e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{tr("charge", "Charge")}</label>
              <select value={chargeType} onChange={(e) => setChargeType(e.target.value as "NONE" | "PERCENTAGE" | "FLAT")} className={inputCls}>
                <option value="NONE">{tr("noCharge", "No charge")}</option>
                <option value="PERCENTAGE">{tr("chargePercentOfAmount", "Percentage of amount")}</option>
                <option value="FLAT">{tr("chargeFlat", "Flat amount")}</option>
              </select>
            </div>
            {chargeType !== "NONE" && (
              <div>
                <label className={labelCls}>
                  {chargeType === "PERCENTAGE" ? tr("chargePercentLabel", "Charge (%)") : tr("chargeDollarLabel", "Charge ($)")}
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  max={chargeType === "PERCENTAGE" ? 100 : undefined}
                  step="0.01"
                  value={chargeValue}
                  onChange={(e) => setChargeValue(e.target.value)}
                  placeholder="0.00"
                  className={inputCls}
                />
              </div>
            )}
          </div>
          {chargeType !== "NONE" && Number(distAmount) > 0 && (
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-blue-50 dark:bg-blue-900/20 p-3">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{tr("charge", "Charge")}</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{fmt(chargeFor(Number(distAmount)))}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{tr("branchReceives", "Branch receives")}</p>
                <p className="text-sm font-semibold text-green-600 dark:text-green-400">{fmt(Number(distAmount))}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{tr("takenFromPartner", "Taken from partner")}</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{fmt(Number(distAmount) + chargeFor(Number(distAmount)))}</p>
              </div>
            </div>
          )}
          <div className="flex items-center gap-3 pt-2">
            <button type="submit" disabled={distSubmitting} className="flex-1 bg-rose-600 text-white text-sm font-medium rounded-xl py-2.5 hover:opacity-90 transition-opacity disabled:opacity-50">
              {distSubmitting ? t("saving") : t("distributeCash")}
            </button>
            <button type="button" onClick={() => setShowDistForm(false)} className="text-sm font-medium text-slate-500 dark:text-slate-400 px-3 hover:text-slate-700 dark:hover:text-slate-200">
              {t("cancel")}
            </button>
          </div>
        </form>
      </Drawer>

      {/* Edit modal */}
      {editRow && (
        <EditRecordModal
          title={isFund(editRow) ? "Edit Cash-In" : "Edit Cash-Out"}
          subtitle={isFund(editRow) ? editRow.code : editRow.branchName}
          url={isFund(editRow)
            ? `/api/fund-sources/${editRow.id}`
            : `/api/partner-distributions/${editRow.id}`}
          fields={isFund(editRow) ? fundFields : distFields}
          initial={{
            ...(isFund(editRow)
              ? { commodityName: editRow.commodityName, cashValue: editRow.cashIn }
              : {
                  amount: editRow.cashOut,
                  branchId: editRow.branchId,
                  fundSourceId: editRow.fundSourceId,
                  notes: editRow.note,
                  chargeType: editRow.chargeType ?? "NONE",
                  chargeValue: editRow.chargeValue ?? undefined,
                }),
            entryDate: toDateInput(editRow.date),
          }}
          onClose={() => setEditRow(null)}
          onSaved={async () => {
            setEditRow(null);
            await load();
          }}
        />
      )}

      {/* History modal */}
      {historyRow && (
        <HistoryModal
          title="Edit History"
          url={isFund(historyRow)
            ? `/api/fund-sources/${historyRow.id}/history`
            : `/api/partner-distributions/${historyRow.id}/history`}
          labels={{
            commodityName: "Commodity", cashValue: "Cash value", amount: "Amount",
            branchId: "Branch", fundSourceId: "Cash-in source", partnerId: "Partner",
            notes: "Notes", note: "Notes", entryDate: "Date", recordedAt: "Date",
            chargeType: "Charge type", chargeValue: "Charge value", chargeAmount: "Charge",
          }}
          onClose={() => setHistoryRow(null)}
        />
      )}
    </div>
  );
}