"use client";

import { useEffect, useState } from "react";
import { apiFetch, logout } from "@/lib/client-auth";
import { useLanguage } from "@/context/LanguageContext";
import CodeInput from "@/components/CodeInput";

type Status = { enabled: boolean; forced: boolean; emailHint: string };

const inputCls =
  "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500";
const labelCls = "block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5";

export default function SecurityPage() {
  const { t } = useLanguage();
  const [status, setStatus] = useState<Status | null>(null);
  const [mode, setMode] = useState<"idle" | "enable" | "disable">("idle");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await apiFetch("/api/account/2fa/status");
    if (res.ok) setStatus(await res.json());
  }
  useEffect(() => { load(); }, []);

  function reset() {
    setMode("idle");
    setCode("");
    setPassword("");
    setError(null);
  }

  async function call(path: string, body?: object) {
    const res = await apiFetch(path, { method: "POST", body: JSON.stringify(body ?? {}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  async function sendCode() {
    setBusy(true);
    setError(null);
    try {
      await call("/api/account/2fa/send-code");
      setMode("enable");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmEnable(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call("/api/account/2fa/enable", { code });
      // sign out straight away so the next sign-in uses the email code
      sessionStorage.setItem("tf_flash", t("tfEnabledSignIn"));
      logout();
    } catch (err) {
      setError((err as Error).message);
      setCode("");
      setBusy(false);
    }
  }

  async function confirmDisable(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call("/api/account/2fa/disable", { password });
      reset();
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-12 bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3 mb-1">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-white">{t("tfTitle")}</h1>
        {status && (
          <span
            className={`text-xs font-medium px-2 py-0.5 rounded ${
              status.enabled
                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300"
            }`}
          >
            {status.enabled ? t("tfStatusOn") : t("tfStatusOff")}
          </span>
        )}
      </div>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
        {t("tfIntro")}{" "}
        {status && <span className="font-medium text-slate-700 dark:text-slate-200">{status.emailHint}</span>}
      </p>

      {error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">{error}</div>
      )}

      {!status && <p className="text-sm text-slate-400">...</p>}

      {status && mode === "idle" && (
        <>
          {!status.enabled && (
            <button
              onClick={sendCode}
              disabled={busy}
              className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-medium rounded-xl px-5 py-2.5 hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "..." : t("tfSendCode")}
            </button>
          )}
          {status.enabled && !status.forced && (
            <button onClick={() => setMode("disable")} className="text-sm font-medium text-red-600 hover:underline">
              {t("tfDisable")}
            </button>
          )}
          {status.forced && <p className="text-xs text-slate-400">{t("tfRequiredNote")}</p>}
        </>
      )}

      {mode === "enable" && (
        <form onSubmit={confirmEnable} className="space-y-5">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t("tfSentTo")}{" "}
            <span className="font-medium text-slate-700 dark:text-slate-200">{status?.emailHint}</span>
          </p>
          <CodeInput app value={code} onChange={setCode} autoFocus disabled={busy} />
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-medium rounded-xl px-5 py-2.5 hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "..." : t("tfConfirmEnable")}
            </button>
            <button
              type="button"
              onClick={reset}
              className="text-sm font-medium text-slate-500 dark:text-slate-400 px-3 hover:text-slate-700 dark:hover:text-slate-200"
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      )}

      {mode === "disable" && (
        <form onSubmit={confirmDisable} className="space-y-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("tfDisableHelp")}</p>
          <div>
            <label className={labelCls}>{t("tfCurrentPassword")}</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={busy}
              className="bg-red-600 text-white text-sm font-medium rounded-xl px-5 py-2.5 hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "..." : t("tfDisable")}
            </button>
            <button
              type="button"
              onClick={reset}
              className="text-sm font-medium text-slate-500 dark:text-slate-400 px-3 hover:text-slate-700 dark:hover:text-slate-200"
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
