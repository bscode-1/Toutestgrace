"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getUser, apiFetch } from "@/lib/client-auth";
import { useLanguage } from "@/context/LanguageContext";
import type { PermissionKey } from "@/lib/permission-constants";
import Logo from "@/components/Logo";

type NavItem = {
  label: string;
  icon: string;
  href?: string;
  // Omit permKey for items that should always be visible (e.g. Dashboard).
  permKey?: PermissionKey;
  children?: NavItem[];
};

type NavSection = {
  label?: string;
  items: NavItem[];
};

export default function Sidebar({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const [user, setUser] = useState<ReturnType<typeof getUser>>(null);
  const [permissions, setPermissions] = useState<Partial<Record<PermissionKey, boolean>> | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const { t } = useLanguage();

  const sections: NavSection[] = [
    {
      items: [{ label: t("dashboard"), icon: "fa-solid fa-house", href: "/admin" }],
    },
    {
      label: t("navOperations"),
      items: [
        {
          label: t("navPartners"),
          icon: "fa-solid fa-handshake",
          children: [
            { label: t("navPartnerList"), icon: "fa-solid fa-address-book", href: "/admin/partners", permKey: "VIEW_PARTNERS" },
            { label: t("navBranchCapital"), icon: "fa-solid fa-vault", href: "/admin/partners/branch-capital", permKey: "VIEW_BRANCH_CAPITAL" },
          ],
        },
        { label: t("branches"), icon: "fa-solid fa-building-columns", href: "/admin/branches", permKey: "VIEW_BRANCHES" },
        { label: t("staff"), icon: "fa-solid fa-users", href: "/admin/staff", permKey: "VIEW_STAFF" },
        { label: t("topups"), icon: "fa-solid fa-credit-card", href: "/admin/topups", permKey: "VIEW_TOPUPS" },
        { label: t("transactions"), icon: "fa-solid fa-right-left", href: "/admin/transactions", permKey: "VIEW_TRANSACTIONS" },
      ],
    },
    {
      label: t("navAccounting"),
      items: [
        { label: t("commissionReport"), icon: "fa-solid fa-percent", href: "/admin/reports/commission", permKey: "VIEW_COMMISSION_REPORT" },
        { label: t("accounts"), icon: "fa-solid fa-book", href: "/admin/accounts", permKey: "VIEW_ACCOUNTS_OVERVIEW" },
        { label: t("expenses"), icon: "fa-solid fa-file-invoice-dollar", href: "/admin/accounts/expenses", permKey: "VIEW_EXPENSES" },
        { label: t("salaries"), icon: "fa-solid fa-money-check-dollar", href: "/admin/accounts/salaries", permKey: "VIEW_SALARIES" },
      ],
    },
    {
      label: t("navAdministration"),
      items: [
        { label: t("navRoles"), icon: "fa-solid fa-user-tag", href: "/admin/roles", permKey: "VIEW_ROLES" },
        { label: t("navPermissions"), icon: "fa-solid fa-shield-halved", href: "/admin/permissions", permKey: "VIEW_PERMISSIONS" },
        { label: t("auditLog"), icon: "fa-solid fa-clipboard-list", href: "/admin/audit-log", permKey: "VIEW_AUDIT_LOG" },
      ],
    },
  ];

  useEffect(() => {
    const u = getUser();
    setUser(u);
    setIsSuperAdmin(u?.role === "SUPER_ADMIN");

    if (u?.role === "SUPER_ADMIN") {
      setPermissions(null);
      return;
    }

    let cancelled = false;
    apiFetch("/api/permissions/me")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed to load permissions"))))
      .then((data) => {
        if (!cancelled) setPermissions(data.permissions ?? {});
      })
      .catch(() => {
        if (!cancelled) setPermissions({});
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-expand whichever group contains the active route.
  useEffect(() => {
    const activeParent = sections
      .flatMap((s) => s.items)
      .find((item) => item.children?.some((child) => child.href === pathname));
    if (activeParent) setOpenGroup(activeParent.label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  function canSee(item: NavItem): boolean {
    if (!item.permKey) return true;
    if (isSuperAdmin) return true;
    if (!permissions) return false;
    return permissions[item.permKey] !== false;
  }

  function visibleChildren(item: NavItem): NavItem[] {
    return item.children?.filter(canSee) ?? [];
  }

  function isVisible(item: NavItem): boolean {
    return item.children ? visibleChildren(item).length > 0 : canSee(item);
  }

  const visibleSections = sections
    .map((s) => ({ ...s, items: s.items.filter(isVisible) }))
    .filter((s) => s.items.length > 0);

  const rowBase = "flex items-center gap-3 px-3 py-2 text-sm text-left border-l-2";
  const rowActive =
    "border-brand bg-slate-100 text-brand font-medium dark:border-teal-400 dark:bg-slate-700/60 dark:text-teal-300";
  const rowIdle =
    "border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700/40 dark:hover:text-slate-100";

  return (
    <aside className="w-64 h-full bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 flex flex-col justify-between overflow-y-auto shrink-0">
      <div>
        <div className="px-5 py-5 border-b border-slate-200 dark:border-slate-700">
          <Logo size={32} nameClassName="text-lg font-semibold text-brand dark:text-teal-300" />
        </div>

        <nav className="py-3">
          {visibleSections.map((section, i) => (
            <div key={section.label ?? i} className={i > 0 ? "mt-4" : ""}>
              {section.label && (
                <p className="px-5 pb-1 text-xs text-slate-400 dark:text-slate-500">{section.label}</p>
              )}

              {section.items.map((item) => {
                if (item.children) {
                  const children = visibleChildren(item);
                  const isOpen = openGroup === item.label;
                  const hasActiveChild = children.some((c) => c.href === pathname);

                  return (
                    <div key={item.label}>
                      <button
                        type="button"
                        onClick={() => setOpenGroup(isOpen ? null : item.label)}
                        aria-expanded={isOpen}
                        className={`${rowBase} w-full ${hasActiveChild ? "border-transparent text-brand font-medium dark:text-teal-300" : rowIdle}`}
                      >
                        <i className={`${item.icon} w-4 text-center text-[13px]`} />
                        <span className="flex-1">{item.label}</span>
                        <i
                          className={`fa-solid fa-chevron-right text-[10px] transition-transform ${
                            isOpen ? "rotate-90" : ""
                          }`}
                        />
                      </button>

                      {isOpen &&
                        children.map((child) => {
                          const active = pathname === child.href;
                          return (
                            <Link
                              key={child.href}
                              href={child.href!}
                              onClick={onNavigate}
                              className={`${rowBase} pl-11 ${active ? rowActive : rowIdle}`}
                            >
                              {child.label}
                            </Link>
                          );
                        })}
                    </div>
                  );
                }

                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href!}
                    onClick={onNavigate}
                    className={`${rowBase} ${active ? rowActive : rowIdle}`}
                  >
                    <i className={`${item.icon} w-4 text-center text-[13px]`} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-700">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-brand flex items-center justify-center text-white text-sm font-semibold shrink-0">
            {user?.name ? user.name.charAt(0).toUpperCase() : "?"}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{user?.name || "..."}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {isSuperAdmin ? t("navSuperAdmin") : user?.role ?? "..."}
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}