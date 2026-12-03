"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-auth";

type Tier = {
  id: string;
  receiverBranchId: string;
  minAmount: number;
  maxAmount: number;
  commissionType: "PERCENTAGE" | "FLAT";
  commissionPercent: number | null;
  commissionFlatAmount: number | null;
  activeFrom: string;
  activeTo: string | null;
  createdAt: string;
};
type BranchInfo = { name: string; currency?: { symbol: string } | null };
type Dest = { id: string; name: string; status?: string };
type ApiErr = { error?: string | { formErrors?: string[] } };

const inputCls =
  "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500";

function apiError(data: ApiErr, fallback: string) {
  const e = data?.error;
  if (typeof e === "string") return e;
  return e?.formErrors?.[0] || fallback;
}

export default function CommissionTiersManager({
  branchId,
  mode,
}: {
  branchId: string;
  mode: "admin" | "manager";
}) {
  const router = useRouter();
  const isAdmin = mode === "admin";

  const [branch, setBranch] = useState<BranchInfo | null>(null);
  const [allBranches, setAllBranches] = useState<Dest[]>([]);
  const [destinations, setDestinations] = useState<Dest[]>([]);
  const [receiverId, setReceiverId] = useState("");
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingTier, setEditingTier] = useState<Tier | null>(null);
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [commissionType, setCommissionType] = useState<"PERCENTAGE" | "FLAT">("PERCENTAGE");
  const [commissionPercent, setCommissionPercent] = useState("");
  const [commissionFlatAmount, setCommissionFlatAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [showHistory, setShowHistory] = useState(false);
  const [copyFrom, setCopyFrom] = useState("");
  const [copying, setCopying] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const [branchRes, tiersRes, listRes] = await Promise.all([
        apiFetch(`/api/branches/${branchId}`),
        apiFetch(`/api/branches/${branchId}/commission-tiers`),
        apiFetch(isAdmin ? "/api/branches" : "/api/branches/directory"),
      ]);
      if (branchRes.ok) setBranch((await branchRes.json()).branch);
      if (listRes.ok) {
        const list = ((await listRes.json()).branches ?? []) as Dest[];
        setAllBranches(list);
        const others = list.filter((b) => b.id !== branchId && (b.status ?? "ACTIVE") === "ACTIVE");
        setDestinations(others);
        const wanted = new URLSearchParams(window.location.search).get("to");
        setReceiverId((cur) =>
          cur && others.some((o) => o.id === cur)
            ? cur
            : wanted && others.some((o) => o.id === wanted)
            ? wanted
            : others[0]?.id || ""
        );
      }
      if (!tiersRes.ok) throw new Error("Failed to load commission tiers");
      setTiers((await tiersRes.json()).tiers);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!branchId) return;
    setShowForm(false);
    setEditingTier(null);
    setCopyFrom("");
    loadData();
  }, [branchId]);

  // ---------- derived ----------
  const currencySymbol = branch?.currency?.symbol || "$";
  const currentTiers = tiers.filter((t) => t.activeTo === null);
  const routeCurrent = currentTiers.filter((t) => t.receiverBranchId === receiverId);
  const routeAll = tiers.filter((t) => t.receiverBranchId === receiverId);
  const visibleTiers = (showHistory ? routeAll : routeCurrent)
    .slice()
    .sort(
      (a, b) =>
        Number(a.minAmount) - Number(b.minAmount) ||
        new Date(b.activeFrom).getTime() - new Date(a.activeFrom).getTime()
    );
  const countFor = (id: string) => currentTiers.filter((t) => t.receiverBranchId === id).length;
  const receiverName = destinations.find((d) => d.id === receiverId)?.name ?? "";
  const copySources = destinations.filter((d) => d.id !== receiverId && countFor(d.id) > 0);

  // ---------- form helpers ----------
  function resetForm() {
    setMinAmount("");
    setMaxAmount("");
    setCommissionType("PERCENTAGE");
    setCommissionPercent("");
    setCommissionFlatAmount("");
    setFormError(null);
    setEditingTier(null);
  }

  function openNewTier() {
    resetForm();
    setShowForm(true);
  }

  function openEditTier(t: Tier) {
    setEditingTier(t);
    setMinAmount(String(t.minAmount));
    setMaxAmount(String(t.maxAmount));
    setCommissionType(t.commissionType);
    setCommissionPercent(t.commissionPercent !== null ? String(t.commissionPercent) : "");
    setCommissionFlatAmount(t.commissionFlatAmount !== null ? String(t.commissionFlatAmount) : "");
    setFormError(null);
    setShowForm(true);
  }

  function checkRange(min: number, max: number, excludeId?: string): string | null {
    if (Number.isNaN(min) || Number.isNaN(max)) return "Enter valid amounts";
    if (max <= min) return "Max amount must be greater than min amount";
    const clash = routeCurrent.find(
      (t) => t.id !== excludeId && min <= Number(t.maxAmount) && max >= Number(t.minAmount)
    );
    if (clash) {
      return `This range overlaps an existing tier (${Number(clash.minAmount).toLocaleString()} – ${Number(
        clash.maxAmount
      ).toLocaleString()}). Start just above the previous max, e.g. 200.01.`;
    }
    return null;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const min = Number(minAmount);
    const max = Number(maxAmount);
    const rangeProblem = checkRange(min, max, editingTier?.id);
    if (rangeProblem) {
      setFormError(rangeProblem);
      return;
    }

    setSubmitting(true);
    try {
      const body: Record<string, unknown> = { minAmount: min, maxAmount: max, commissionType };
      if (commissionType === "PERCENTAGE") body.commissionPercent = Number(commissionPercent);
      else body.commissionFlatAmount = Number(commissionFlatAmount);

      const res = editingTier
        ? await apiFetch(`/api/branches/${branchId}/commission-tiers/${editingTier.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          })
        : await apiFetch(`/api/branches/${branchId}/commission-tiers`, {
            method: "POST",
            body: JSON.stringify({ ...body, receiverBranchId: receiverId }),
          });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(apiError(data, "Failed to save tier"));
      }
      resetForm();
      setShowForm(false);
      await loadData();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function retireTier(t: Tier) {
    if (
      !confirm(
        "Retire this commission tier? Past transactions keep referencing it, but it will no longer be used for new transfers."
      )
    )
      return;
    try {
      const res = await apiFetch(`/api/branches/${branchId}/commission-tiers/${t.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(apiError(data, "Failed to retire tier"));
      await loadData();
    } catch (err) {
      alert((err as Error).message);
    }
  }

  async function copyFromRoute() {
    if (!copyFrom || !receiverId) return;
    const source = currentTiers.filter((t) => t.receiverBranchId === copyFrom);
    const fromName = destinations.find((d) => d.id === copyFrom)?.name ?? "";
    if (
      !confirm(
        `Copy ${source.length} tier(s) from ${branch?.name} → ${fromName} to ${branch?.name} → ${receiverName}? You can edit them afterwards.`
      )
    )
      return;

    setCopying(true);
    try {
      for (const s of source) {
        const body: Record<string, unknown> = {
          receiverBranchId: receiverId,
          minAmount: Number(s.minAmount),
          maxAmount: Number(s.maxAmount),
          commissionType: s.commissionType,
        };
        if (s.commissionType === "PERCENTAGE") body.commissionPercent = Number(s.commissionPercent);
        else body.commissionFlatAmount = Number(s.commissionFlatAmount);

        const res = await apiFetch(`/api/branches/${branchId}/commission-tiers`, {
          method: "POST",
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(apiError(data, "Failed to copy a tier"));
        }
      }
      setCopyFrom("");
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setCopying(false);
      await loadData();
    }
  }

  // ---------- render ----------
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          {isAdmin && (
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
              <a href={`/admin/branches/${branchId}`} className="hover:underline">
                {branch?.name || "Branch"}
              </a>
              <i className="fa-solid fa-chevron-right text-[10px]" />
              <span>Commission Tiers</span>
            </div>
          )}
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Commission Tiers</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {receiverName
              ? `Tariff for ${branch?.name || "this branch"} → ${receiverName}. The matching tier is picked by amount.`
              : "Each destination branch has its own tariff."}
          </p>
        </div>
        <button
          onClick={openNewTier}
          disabled={!receiverId}
          className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-medium rounded-xl px-4 py-2.5 hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          <i className="fa-solid fa-plus text-xs" />
          New Tier
        </button>
      </div>

      {/* Admin: choose which branch is the SENDER */}
      {isAdmin && allBranches.length > 0 && (
        <div className="mb-5">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-2">Sender branch</p>
          <select
            value={branchId}
            onChange={(e) => router.push(`/admin/branches/${e.target.value}/commission`)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {allBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Destination chips */}
      {destinations.length > 0 && (
        <div className="mb-6">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-2">Destination branch</p>
          <div className="flex flex-wrap gap-2">
            {destinations.map((d) => {
              const n = countFor(d.id);
              const active = d.id === receiverId;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setReceiverId(d.id);
                    setShowForm(false);
                    resetForm();
                    setCopyFrom("");
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors ${
                    active
                      ? "bg-blue-50 dark:bg-blue-900/30 border-blue-300 dark:border-blue-600 text-blue-700 dark:text-blue-400"
                      : "border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {branch?.name} → {d.name}
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                      n === 0
                        ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {n === 0 ? "none" : n}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Admin: jump to the opposite direction */}
          {isAdmin && receiverId && (
            <button
              type="button"
              onClick={() => router.push(`/admin/branches/${receiverId}/commission?to=${branchId}`)}
              className="mt-3 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              <i className="fa-solid fa-arrow-right-arrow-left mr-1.5" />
              Configure the reverse route: {receiverName} → {branch?.name}
            </button>
          )}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-800 rounded-2xl p-5 shadow-sm mb-6 space-y-4 card-hover"
        >
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {editingTier ? "Revise commission tier" : "Add a commission tier"}
            <span className="font-normal text-slate-400">
              {" "}
              · {branch?.name} → {receiverName}
            </span>
          </h3>
          {editingTier && (
            <p className="text-xs text-amber-500">
              Saving will retire the current tier and create a new one — this preserves history for past transactions.
            </p>
          )}

          {formError && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Min amount
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                placeholder="e.g. 100"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Max amount
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                placeholder="e.g. 200"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Commission type
              </label>
              <div className="flex gap-3">
                {(["PERCENTAGE", "FLAT"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCommissionType(type)}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                      commissionType === type
                        ? "bg-blue-50 dark:bg-blue-900/30 border-blue-300 dark:border-blue-600 text-blue-700 dark:text-blue-400"
                        : "border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {type === "PERCENTAGE" ? "Percentage" : "Flat Fee"}
                  </button>
                ))}
              </div>
            </div>

            {commissionType === "PERCENTAGE" ? (
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Commission percent (%)
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  max="100"
                  step="0.01"
                  value={commissionPercent}
                  onChange={(e) => setCommissionPercent(e.target.value)}
                  placeholder="e.g. 2.5"
                  className={inputCls}
                />
              </div>
            ) : (
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Flat fee ({currencySymbol})
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={commissionFlatAmount}
                  onChange={(e) => setCommissionFlatAmount(e.target.value)}
                  placeholder="e.g. 5"
                  className={inputCls}
                />
              </div>
            )}
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-medium rounded-xl px-5 py-2.5 hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {submitting ? "Saving..." : editingTier ? "Save Revision" : "Create Tier"}
            </button>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="text-sm font-medium text-slate-500 dark:text-slate-400 px-5 py-2.5 hover:text-slate-700 dark:hover:text-slate-200"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading && <p className="text-sm text-slate-500">Loading tiers...</p>}
      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 inline-block">
          {error}
        </p>
      )}

      {!loading && destinations.length === 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-10 text-center shadow-sm">
          <i className="fa-solid fa-building-columns text-3xl text-slate-300 dark:text-slate-600 mb-3" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            There are no other active branches to send to, so there is nothing to configure yet.
          </p>
        </div>
      )}

      {!loading && receiverId && routeCurrent.length === 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-8 text-center shadow-sm mb-4">
          <i className="fa-solid fa-percent text-3xl text-slate-300 dark:text-slate-600 mb-3" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No tariff configured for {branch?.name} → {receiverName}. Transfers on this route are blocked until a range is added.
          </p>
          {copySources.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <select
                value={copyFrom}
                onChange={(e) => setCopyFrom(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-sm text-slate-700 dark:text-slate-200"
              >
                <option value="">Copy tariff from…</option>
                {copySources.map((d) => (
                  <option key={d.id} value={d.id}>
                    {branch?.name} → {d.name} ({countFor(d.id)} tiers)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={copyFromRoute}
                disabled={!copyFrom || copying}
                className="text-sm font-medium rounded-xl px-4 py-2 border border-blue-300 text-blue-700 dark:text-blue-400 disabled:opacity-50"
              >
                {copying ? "Copying..." : "Copy"}
              </button>
            </div>
          )}
        </div>
      )}

      {!loading && receiverId && routeAll.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm overflow-hidden card-hover">
          <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 dark:border-slate-700">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {branch?.name} → {receiverName}
            </p>
            <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showHistory}
                onChange={(e) => setShowHistory(e.target.checked)}
              />
              Show history
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-700 text-left text-xs text-slate-400 uppercase tracking-wide">
                  <th className="px-5 py-3 font-medium">Amount Range</th>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium">Charge</th>
                  <th className="px-5 py-3 font-medium">Last Changed</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {visibleTiers.map((t) => (
                  <tr
                    key={t.id}
                    className="border-b border-slate-50 dark:border-slate-700/50 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors"
                  >
                    <td className="px-5 py-4 font-medium text-slate-900 dark:text-white">
                      {currencySymbol}
                      {Number(t.minAmount).toLocaleString()} – {currencySymbol}
                      {Number(t.maxAmount).toLocaleString()}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                          t.commissionType === "FLAT"
                            ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400"
                            : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                        }`}
                      >
                        {t.commissionType === "FLAT" ? "Flat Fee" : "Percentage"}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-semibold text-slate-900 dark:text-white">
                      {t.commissionType === "FLAT"
                        ? `${currencySymbol}${Number(t.commissionFlatAmount)}`
                        : `${Number(t.commissionPercent)}%`}
                    </td>
                    <td className="px-5 py-4 text-slate-500 dark:text-slate-400">
                      {new Date(t.activeFrom).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-5 py-4">
                      {t.activeTo === null ? (
                        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                          Current
                        </span>
                      ) : (
                        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400">
                          Retired{" "}
                          {new Date(t.activeTo).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {t.activeTo === null && (
                        <div className="flex items-center gap-3 justify-end">
                          <button
                            onClick={() => openEditTier(t)}
                            className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                            aria-label="Edit"
                          >
                            <i className="fa-solid fa-pen text-xs" />
                          </button>
                          <button
                            onClick={() => retireTier(t)}
                            className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                            aria-label="Retire"
                          >
                            <i className="fa-solid fa-trash text-xs" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}