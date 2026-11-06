"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ROLE_LABELS, type Permission } from "@/lib/permissions";
import { CurrentUserProvider, type CurrentUser } from "@/components/CurrentUserProvider";

type NavItem = {
  href: string;
  label: string;
  // Shown when the user has at least one of these (empty = everyone)
  anyOf: Permission[];
};

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", anyOf: [] },
  {
    href: "/dashboard/employees",
    label: "Employees",
    anyOf: ["employee.read.all", "employee.read.team"],
  },
  { href: "/dashboard/attendance", label: "Attendance", anyOf: ["attendance.read"] },
  { href: "/dashboard/leave", label: "Leave", anyOf: ["leave.apply", "leave.review"] },
  { href: "/dashboard/holidays", label: "Holidays", anyOf: [] },
  { href: "/dashboard/departments", label: "Departments", anyOf: ["department.manage"] },
  { href: "/dashboard/designations", label: "Designations", anyOf: ["designation.manage"] },
  { href: "/dashboard/leave-types", label: "Leave Types", anyOf: ["leave.type.manage"] },
];

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export default function DashboardShell({
  user,
  children,
}: {
  user: CurrentUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibleItems = NAV_ITEMS.filter(
    (item) =>
      item.anyOf.length === 0 || item.anyOf.some((p) => user.permissions.includes(p))
  );

  // The user's own profile, for roles that cannot see the full employee list
  const showMyProfile =
    user.employeeId && !user.permissions.includes("employee.read.all");

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/");
      router.refresh();
    }
  }

  function isActive(href: string) {
    return href === "/dashboard" ? pathname === href : pathname.startsWith(href);
  }

  const nav = (
    <nav className="flex flex-col gap-1">
      {visibleItems.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          onClick={() => setMenuOpen(false)}
          className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
            isActive(item.href)
              ? "bg-blue-50 text-blue-700"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          {item.label}
        </Link>
      ))}

      {showMyProfile && (
        <Link
          href={`/dashboard/employees/${user.employeeId}`}
          onClick={() => setMenuOpen(false)}
          className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
            pathname === `/dashboard/employees/${user.employeeId}`
              ? "bg-blue-50 text-blue-700"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          My Profile
        </Link>
      )}
    </nav>
  );

  return (
    <CurrentUserProvider user={user}>
      <div className="min-h-screen bg-slate-100">
        {/* Header */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200">
          <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                className="lg:hidden rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700"
                aria-label="Toggle navigation"
              >
                ☰
              </button>

              <Link href="/dashboard" className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
                  E
                </span>
                <span className="hidden sm:block">
                  <span className="block text-base font-bold text-slate-900 leading-tight">
                    EAG Softwares
                  </span>
                  <span className="block text-xs text-slate-500">HRMS</span>
                </span>
              </Link>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-bold">
                {initials(user.name)}
              </div>

              <div className="hidden sm:block">
                <p className="text-sm font-semibold text-slate-900 leading-tight">{user.name}</p>
                <p className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="ml-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {loggingOut ? "Logging out..." : "Logout"}
              </button>
            </div>
          </div>
        </header>

        <div className="flex">
          {/* Sidebar (desktop) */}
          <aside className="hidden lg:block w-60 shrink-0 border-r border-slate-200 bg-white min-h-[calc(100vh-61px)] p-4">
            {nav}
          </aside>

          {/* Sidebar (mobile) */}
          {menuOpen && (
            <aside className="lg:hidden fixed inset-x-0 top-[61px] z-10 bg-white border-b border-slate-200 p-4 shadow-md">
              {nav}
            </aside>
          )}

          <main className="flex-1 min-w-0">{children}</main>
        </div>
      </div>
    </CurrentUserProvider>
  );
}
