"use client";

import React, { useState, useEffect } from "react";
import { useTheme } from "@/context/ThemeContext";
import { logout, apiFetch, getUser } from "@/lib/client-auth";
import { useLanguage } from "@/context/LanguageContext";
import RoleBadge from "@/components/RoleBadge";

const iconBtn =
  "flex h-9 w-9 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700";

export default function TopBar({ onMenuToggle }: { onMenuToggle: () => void }) {
  const { theme, toggleTheme } = useTheme();
  const [showNotif, setShowNotif] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [today, setToday] = useState("");
  const [branchName, setBranchName] = useState<string | null>(null);
  const [role, setRole] = useState("");
  const { language, setLanguage, t } = useLanguage();

  useEffect(() => {
    setToday(
      new Date().toLocaleDateString(language === "fr" ? "fr-FR" : "en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    );
  }, [language]);

  useEffect(() => {
    const user = getUser();
    if (!user) return;

    setRole(user.role ?? "");

    if (user.role === "SUPER_ADMIN" || !user.branchId) return;

    apiFetch(`/api/branches/${user.branchId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.branch?.name) setBranchName(data.branch.name);
      })
      .catch(() => {});
  }, []);

  return (
    <header className="relative flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-700 dark:bg-slate-800 lg:px-6">
      <div className="flex items-center gap-3">
        <button onClick={onMenuToggle} className={`${iconBtn} lg:hidden`} aria-label={t("topMenu")}>
          <i className="fa-solid fa-bars" />
        </button>

        <div className="flex items-baseline gap-2 rounded-md border border-slate-200 px-3 py-1.5 dark:border-slate-600">
          <span className="text-sm text-slate-800 dark:text-slate-100">
            {branchName ?? t("allBranches")}
          </span>
          {role === "SUPER_ADMIN" && (
            <span className="hidden text-xs text-slate-500 dark:text-slate-400 sm:inline">
              {t("systemOverview")}
            </span>
          )}
        </div>

        <RoleBadge role={role} />

        <span className="hidden text-sm text-slate-500 first-letter:uppercase dark:text-slate-400 sm:inline">
          {today}
        </span>
      </div>

      <div className="flex items-center gap-1 lg:gap-2">
        <a href="/admin/reports" className={iconBtn} aria-label={t("topReports")} title={t("topReports")}>
          <i className="fa-solid fa-chart-simple text-sm" />
        </a>

        <button
          onClick={() => setLanguage(language === "en" ? "fr" : "en")}
          className="h-9 rounded-md px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          {language === "en" ? "FR" : "EN"}
        </button>

        <button onClick={toggleTheme} className={iconBtn} aria-label={t("topTheme")}>
          {theme === "light" ? <i className="fa-solid fa-sun" /> : <i className="fa-solid fa-moon" />}
        </button>

        <div className="relative">
          <button
            onClick={() => setShowNotif(!showNotif)}
            className={iconBtn}
            aria-label={t("topNotifications")}
          >
            <i className="fa-solid fa-bell" />
          </button>

          {showNotif && (
            <div className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-slate-200 bg-white shadow-md dark:border-slate-700 dark:bg-slate-800">
              <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-700">
                <h3 className="text-sm">{t("topNotifications")}</h3>
              </div>
              <p className="px-4 py-4 text-sm text-slate-500 dark:text-slate-400">
                {t("topNoNotifications")}
              </p>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className={iconBtn}
            aria-label={t("topProfile")}
          >
            <i className="fa-solid fa-user-circle text-xl" />
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 top-11 z-50 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-md dark:border-slate-700 dark:bg-slate-800">
              <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-700">
                <RoleBadge role={role} />
              </div>
              <a
                href="/account/change-password"
                onClick={() => setShowProfileMenu(false)}
                className="block px-4 py-3 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {t("topChangePassword")}
              </a>
              <a
                href="/account/security"
                onClick={() => setShowProfileMenu(false)}
                className="block px-4 py-3 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {t("tfSecurity")}
              </a>
            </div>
          )}
        </div>

        <button
          onClick={logout}
          className={`${iconBtn} hover:!bg-red-50 hover:text-red-600 dark:hover:!bg-red-900/20`}
          aria-label={t("topLogout")}
          title={t("topLogout")}
        >
          <i className="fa-solid fa-right-from-bracket" />
        </button>
      </div>
    </header>
  );
}