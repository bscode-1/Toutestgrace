"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logout, getUser } from "@/lib/client-auth";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import Logo from "@/components/Logo";
import RoleBadge from "@/components/RoleBadge";

export default function BranchLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { t, language, setLanguage } = useLanguage();
  const [userName, setUserName] = useState("");
  const [today, setToday] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [permissions, setPermissions] = useState<Record<string, boolean> | null>(null);

  const [branchName, setBranchName] = useState("");
  const [role, setRole] = useState("");
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const locale = language === "fr" ? "fr-FR" : "en-US";

  const NAV_ITEMS: {
    label: string;
    href: string;
    icon: string;
    permission: string | null;
    roles?: string[];
  }[] = [
    { label: t("dashboard"), href: "/branch", icon: "fa-house", permission: null },
    { label: t("newTransfer"), href: "/branch/new-transfer", icon: "fa-paper-plane", permission: "CREATE_TRANSFER" },
    { label: t("completePickup"), href: "/branch/complete", icon: "fa-hand-holding-dollar", permission: "COMPLETE_PICKUP" },
    { label: t("refund"), href: "/branch/refund", icon: "fa-rotate-left", permission: "PROCESS_REFUND" },
    { label: t("transactions"), href: "/branch/transactions", icon: "fa-right-left", permission: "VIEW_TRANSACTIONS" },
    { label: t("navCommission"), href: "/branch/commission", icon: "fa-percent", permission: null, roles: ["BRANCH_MANAGER"] },
    { label: t("navCommission"), href: "/branch/tariffs", icon: "fa-percent", permission: null, roles: ["TELLER"] },
    { label: t("navTeam"), href: "/branch/team", icon: "fa-users", permission: null, roles: ["BRANCH_MANAGER"] },
    { label: t("navCapitalReturns"), href: "/branch/capital", icon: "fa-money-bill-transfer", permission: null, roles: ["BRANCH_MANAGER"] },
    { label: t("navMyWallet"), href: "/branch/wallet", icon: "fa-wallet", permission: null, roles: ["TELLER"] },
    { label: t("navManagerCash"), href: "/branch/manager-cash", icon: "fa-coins", permission: null, roles: ["TELLER"] },
  ];

  useEffect(() => {
    const user = getUser();
    if (user) {
      setUserName(user.name);
      setRole(user.role ?? "");
    }
  }, []);

  useEffect(() => {
    setToday(
      new Date().toLocaleDateString(locale, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    );
  }, [locale]);

  useEffect(() => {
    fetch("/api/branch/me/permissions", {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setPermissions(data.permissions));
  }, []);

  useEffect(() => {
    const user = getUser();
    if (!user?.branchId) return;
    fetch(`/api/branches/${user.branchId}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setBranchName(data.branch.name));
  }, []);

  const visibleNav = NAV_ITEMS.filter(
    (item) =>
      (!item.roles || item.roles.includes(role)) &&
      (item.permission === null || permissions === null || permissions[item.permission])
  );

  const rowBase = "flex items-center gap-3 px-3 py-2 text-sm border-l-2";
  const rowActive =
    "border-brand bg-slate-100 text-brand font-medium dark:border-teal-400 dark:bg-slate-700/60 dark:text-teal-300";
  const rowIdle =
    "border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700/40 dark:hover:text-slate-100";

  function renderNav(onNavigate?: () => void) {
    return visibleNav.map((item) => {
      const active = pathname === item.href;
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={onNavigate}
          className={`${rowBase} ${active ? rowActive : rowIdle}`}
        >
          <i className={`fa-solid ${item.icon} w-4 text-center text-[13px]`} />
          {item.label}
        </Link>
      );
    });
  }

  function renderUserBlock() {
    return (
      <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-700">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-brand flex items-center justify-center text-white text-sm font-semibold shrink-0">
            {userName ? userName.charAt(0).toUpperCase() : "?"}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{userName || "..."}</p>
            <div className="mt-0.5">
              <RoleBadge role={role} />
            </div>
          </div>
        </div>
        <button
          onClick={logout}
          className="mt-3 w-full text-left text-sm text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
        >
          <i className="fa-solid fa-right-from-bracket w-4 text-center mr-2" />
          {t("topLogout")}
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-slate-100 dark:bg-slate-900 overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-64 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 flex-col shrink-0">
        <div className="px-5 py-5 border-b border-slate-200 dark:border-slate-700">
          <Logo size={32} nameClassName="text-lg font-semibold text-brand dark:text-teal-300" />
        </div>
        <nav className="py-3 flex-1 overflow-y-auto">{renderNav()}</nav>
        {renderUserBlock()}
      </aside>

      {/* Mobile overlay */}
      <div
        className={`fixed inset-0 bg-black/50 z-40 lg:hidden transition-opacity duration-300 ${
          sidebarOpen ? "opacity-100 visible" : "opacity-0 invisible"
        }`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Mobile drawer */}
      <div
        className={`lg:hidden fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 transition-transform duration-300 flex flex-col ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-5 py-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-700">
          <Logo size={32} nameClassName="text-lg font-semibold text-brand dark:text-teal-300" />
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
            aria-label={t("layoutCloseMenu")}
          >
            <i className="fa-solid fa-xmark text-slate-500 dark:text-slate-400" />
          </button>
        </div>
        <nav className="py-3 flex-1 overflow-y-auto">{renderNav(() => setSidebarOpen(false))}</nav>
        {renderUserBlock()}
      </div>

      {/* Main column */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <header className="h-14 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between px-4 lg:px-6 shrink-0">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
              aria-label={t("layoutOpenMenu")}
            >
              <i className="fa-solid fa-bars text-slate-600 dark:text-slate-300" />
            </button>

            {branchName && (
              <p className="hidden sm:block text-sm font-semibold text-slate-800 dark:text-slate-100">
                {branchName}
              </p>
            )}

            <div className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-600" />

            <p className="hidden sm:block text-sm text-slate-500 dark:text-slate-400 first-letter:uppercase">
              {today}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setLanguage(language === "en" ? "fr" : "en")}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-600 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              {language === "en" ? "FR" : "EN"}
            </button>
            <button
              onClick={toggleTheme}
              className="w-8 h-8 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
              aria-label={t("topTheme")}
            >
              {theme === "light" ? (
                <i className="fa-regular fa-moon text-slate-500" />
              ) : (
                <i className="fa-regular fa-sun text-slate-300" />
              )}
            </button>

            <div className="relative">
              <button
                onClick={() => setShowProfileMenu((v) => !v)}
                className="w-8 h-8 rounded bg-brand flex items-center justify-center text-white text-xs font-semibold"
                aria-label={t("topProfile")}
              >
                {userName ? userName.charAt(0).toUpperCase() : "?"}
              </button>
              {showProfileMenu && (
                <div
                  className="absolute right-0 mt-2 w-52 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded py-1 z-50"
                  onMouseLeave={() => setShowProfileMenu(false)}
                >
                  <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-700">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{userName}</p>
                    <div className="mt-1">
                      <RoleBadge role={role} />
                    </div>
                  </div>
                  <Link
                    href="/account/change-password"
                    onClick={() => setShowProfileMenu(false)}
                    className="flex items-center gap-2 px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <i className="fa-solid fa-key w-4 text-center" />
                    {t("topChangePassword")}
                  </Link>

                  <Link
                    href="/account/security"
                    onClick={() => setShowProfileMenu(false)}
                    className="flex items-center gap-2 px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <i className="fa-solid fa-shield-halved w-4 text-center" />
                    {t("tfSecurity")}
                  </Link>
                  
                  <button
                    onClick={logout}
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <i className="fa-solid fa-right-from-bracket w-4 text-center" />
                    {t("topLogout")}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}