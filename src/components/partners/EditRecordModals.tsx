"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-auth";
import { todayLocal } from "@/lib/entry-date";

export type FieldConfig = {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "select";
  options?: { value: string; label: string }[];
  prefix?: string;                                  // e.g. "$" shown inside number inputs
  full?: boolean;                                   // span the full width (text fields do by default)
  showIf?: (form: Record<string, any>) => boolean;  // hide the field until it is relevant
};

const baseInput =
  "w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:[color-scheme:dark]";

/* ---------- Shared shell: backdrop, header, scrolling body, footer ---------- */
function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-800"
      >
        <div className="flex items-start justify-between gap-4 px-6 pb-4 pt-6">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-1 rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-200"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-5">{children}</div>

        {footer && (
          <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-700">{footer}</div>
        )}
      </div>
    </div>
  );
}

/* ---------- Edit modal ---------- */
export function EditRecordModal({
  title,
  subtitle,
  url,
  fields,
  initial,
  onClose,
  onSaved,
}: {
  title: string;
  subtitle?: string;
  url: string;                       // PATCH url
  fields: FieldConfig[];
  initial: Record<string, any>;      // current values keyed by field key
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<Record<string, any>>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const visible = fields.filter((f) => !f.showIf || f.showIf(form));

  const isChanged = (f: FieldConfig) => {
    const v = form[f.key];
    if (v === "" || v === undefined) return false;
    return String(v) !== String(initial[f.key] ?? "");
  };
  const changed = visible.filter(isChanged);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (changed.length === 0) return;
    setSaving(true);
    setError("");
    const body: Record<string, any> = {};
    for (const f of changed) {
      const v = form[f.key];
      body[f.key] = f.type === "number" ? Number(v) : v;
    }
    try {
      const res = await apiFetch(url, { method: "PATCH", body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save");
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            {changed.length === 0
              ? "No changes yet"
              : `${changed.length} unsaved change${changed.length > 1 ? "s" : ""}`}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-record-form"
              disabled={saving || changed.length === 0}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </div>
      }
    >
      <form id="edit-record-form" onSubmit={save} className="grid grid-cols-2 gap-4">
        {visible.map((f) => {
          const span = f.full || f.type === "text" ? "col-span-2" : "col-span-2 sm:col-span-1";
          const id = `edit-${f.key}`;
          return (
            <div key={f.key} className={span}>
              <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {f.label}
                {isChanged(f) && (
                  <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-blue-500 align-middle" />
                )}
              </label>

              {f.type === "select" ? (
                <select
                  id={id}
                  className={`${baseInput} px-3.5`}
                  value={form[f.key] ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                >
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              ) : (
                <div className="relative">
                  {f.prefix && (
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                      {f.prefix}
                    </span>
                  )}
                  <input
                    id={id}
                    type={f.type}
                    step={f.type === "number" ? "0.01" : undefined}
                    max={f.type === "date" ? todayLocal() : undefined}
                    className={`${baseInput} ${f.prefix ? "pl-8 pr-3.5" : "px-3.5"}`}
                    value={form[f.key] ?? ""}
                    onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                  />
                </div>
              )}
            </div>
          );
        })}

        {error && (
          <div className="col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}
      </form>
    </ModalShell>
  );
}

/* ---------- History modal ---------- */
export function HistoryModal({
  title,
  url,
  labels,
  onClose,
}: {
  title: string;
  url: string;                        // GET history url
  labels: Record<string, string>;     // field key → readable label
  onClose: () => void;
}) {
  const [items, setItems] = useState<any[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch(url)
      .then((r) => r.json())
      .then((j) => setItems(j.history ?? []))
      .catch(() => setError("Failed to load history"));
  }, [url]);

  const fmt = (k: string, v: any) => {
    if (v === null || v === undefined || v === "") return "—";
    if (k === "recordedAt" || k === "entryDate") {
      return new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
    return String(v);
  };

  return (
    <ModalShell
      title={title}
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            Close
          </button>
        </div>
      }
    >
      {error && <p className="text-sm text-red-600">{error}</p>}
      {items === null && !error && <p className="text-sm text-slate-400">Loading...</p>}
      {items?.length === 0 && <p className="text-sm text-slate-400">No edits yet.</p>}

      <ol className="space-y-3">
        {items?.map((h) => (
          <li key={h.id} className="rounded-xl border border-slate-100 p-4 dark:border-slate-700">
            <div className="mb-3 flex items-center justify-between gap-3 text-xs text-slate-400">
              <span className="font-medium text-slate-500 dark:text-slate-300">{h.editedBy}</span>
              <span>{new Date(h.createdAt).toLocaleString()}</span>
            </div>
            <div className="space-y-2">
              {Object.keys(h.after ?? {}).map((k) => (
                <div key={k} className="grid grid-cols-[110px_1fr] items-center gap-3 text-sm">
                  <span className="text-slate-400">{labels[k] ?? k}</span>
                  <span>
                    <span className="text-rose-600 line-through dark:text-rose-400">{fmt(k, h.before?.[k])}</span>
                    <i className="fa-solid fa-arrow-right mx-2 text-[10px] text-slate-300 dark:text-slate-500" />
                    <span className="font-medium text-green-600 dark:text-green-400">{fmt(k, h.after[k])}</span>
                  </span>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </ModalShell>
  );
}