"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ROLE_LABELS, type Permission } from "@/lib/permissions";
import { CurrentUserProvider, type CurrentUser } from "@/components/CurrentUserProvider";
import { Icon, type IconName } from "@/components/icons";

type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  // Shown when the user has at least one of these (empty = everyone)
  anyOf: Permission[];
};

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: "home", anyOf: [] }],
  },
    {
    title: "Performance",
    items: [
      {
        href: "/dashboard/performance",
        label: "Performance",
        icon: "badge",
        anyOf: [],
      },
    ],
  },
  {
  title: "People",
  items: [
    {
      href: "/dashboard/employees",
      label: "Employees",
      icon: "users",
      anyOf: ["employee.read.all", "employee.read.team"],
    },
    {
      href: "/dashboard/employee-change-requests",
      label: "Employee Change Requests",
      icon: "list",
      anyOf: ["employee.details.request.read.all"],
    },
  ],
},
  {
    title: "Time & Leave",
    items: [
      { href: "/dashboard/attendance", label: "Attendance", icon: "clock", anyOf: ["attendance.read"] },
      { href: "/dashboard/leave", label: "Leave", icon: "leave", anyOf: ["leave.apply", "leave.review"] },
      { href: "/dashboard/holidays", label: "Holidays", icon: "calendar", anyOf: [] },
    ],
  },
  {
    title: "Payroll",
    items: [
      { href: "/dashboard/payroll", label: "Payroll", icon: "wallet", anyOf: ["payroll.manage", "payroll.read.self"] },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/dashboard/departments", label: "Departments", icon: "building", anyOf: ["department.manage"] },
      { href: "/dashboard/designations", label: "Designations", icon: "badge", anyOf: ["designation.manage"] },
      { href: "/dashboard/leave-types", label: "Leave Types", icon: "list", anyOf: ["leave.type.manage"] },
      { href: "/dashboard/users", label: "User Accounts", icon: "key", anyOf: ["user.manage"] },
      { href: "/dashboard/settings", label: "Settings", icon: "settings", anyOf: ["settings.manage"] },
    ],
  },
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

  const allowed = (item: NavItem) =>
    item.anyOf.length === 0 || item.anyOf.some((p) => user.permissions.includes(p));

  // The user's own profile, for roles that cannot see the full employee list
  const myProfileHref =
    user.employeeId && !user.permissions.includes("employee.read.all")
      ? `/dashboard/employees/${user.employeeId}`
      : null;

  const sections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: [
      ...section.items.filter(allowed),
      ...(section.title === "People" && myProfileHref
        ? [{ href: myProfileHref, label: "My Profile", icon: "user" as const, anyOf: [] }]
        : []),
    ],
  })).filter((section) => section.items.length > 0);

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
    if (href === "/dashboard") return pathname === href;
    if (href === myProfileHref) return pathname === href;
    // "Employees" should not light up while viewing my own profile
    return pathname.startsWith(href) && pathname !== myProfileHref;
  }

  const nav = (
    <nav className="flex flex-col gap-6" aria-label="Main">
      {sections.map((section) => (
        <div key={section.title}>
          <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            {section.title}
          </p>
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition ${
                      active
                        ? "bg-white/10 text-white font-medium shadow-[inset_2px_0_0_0_#93c5fd]"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <Icon name={item.icon} className="w-[18px] h-[18px] shrink-0 opacity-90" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <Link href="/dashboard" className="flex items-center gap-3 px-3">
      <span className="w-9 h-9 rounded-md bg-white text-blue-800 flex items-center justify-center font-bold tracking-tight">
        EAG
      </span>
      <span>
        <span className="block text-sm font-semibold text-white leading-tight">EAG Softwares</span>
        <span className="block text-xs text-slate-400">Human Resources</span>
      </span>
    </Link>
  );

  return (
    <CurrentUserProvider user={user}>
      <div className="min-h-screen lg:pl-64">
        {/* Sidebar (desktop) */}
        <aside className="hidden lg:flex fixed inset-y-0 left-0 w-64 flex-col bg-blue-800 border-r border-blue-900">
          <div className="h-16 flex items-center border-b border-white/10 px-2">{brand}</div>
          <div className="sidebar-scroll flex-1 overflow-y-auto px-3 py-6">{nav}</div>
          <div className="px-5 py-4 border-t border-white/10 text-[11px] text-slate-400">
            © {new Date().getFullYear()} EAG Softwares
          </div>
        </aside>

        {/* Sidebar (mobile) */}
        {menuOpen && (
          <div className="lg:hidden fixed inset-0 z-30 flex">
            <button type="button" aria-label="Close navigation" className="flex-1 bg-slate-900/40 order-2" onClick={() => setMenuOpen(false)} />
            <aside className="w-72 max-w-[85%] bg-blue-800 flex flex-col">
              <div className="h-16 flex items-center border-b border-white/10 px-2">{brand}</div>
              <div className="sidebar-scroll flex-1 overflow-y-auto px-3 py-6">{nav}</div>
            </aside>
          </div>
        )}

        {/* Top bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200">
          <div className="h-full px-4 sm:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="lg:hidden rounded-md border border-slate-300 p-2 text-slate-700 hover:bg-slate-50"
                aria-label="Open navigation"
              >
                <Icon name="menu" />
              </button>
              <span className="lg:hidden text-sm font-semibold text-slate-900">EAG Softwares HRMS</span>
            </div>

            <div className="flex items-center gap-4">
              <Link
                href="/dashboard/account"
                title="My Account"
                className="flex items-center gap-3 rounded-md px-2 py-1 -mx-2 hover:bg-slate-100 transition"
              >
                <div className="hidden sm:block text-right">
                  <p className="text-sm font-medium text-slate-900 leading-tight">{user.name}</p>
                  <p className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
                </div>
                <div className="w-9 h-9 rounded-full bg-slate-100 ring-1 ring-slate-200 text-slate-700 flex items-center justify-center text-sm font-semibold">
                  {initials(user.name)}
                </div>
              </Link>
              <div className="h-6 w-px bg-slate-200" aria-hidden />
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              >
                <Icon name="logout" className="w-4 h-4" />
                <span className="hidden sm:inline">{loggingOut ? "Signing out..." : "Sign out"}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="min-w-0">{children}</main>
      </div>
    </CurrentUserProvider>
  );
}
