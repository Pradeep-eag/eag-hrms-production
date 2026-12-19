"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ROLE_LABELS, type Permission } from "@/lib/permissions";
import {
  CurrentUserProvider,
  type CurrentUser,
} from "@/components/CurrentUserProvider";
import { Icon, type IconName } from "@/components/icons";

type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  anyOf: Permission[];
};

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: "home", anyOf: [] },
      { href: "/dashboard/performance", label: "Performance", icon: "chart", anyOf: [] },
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
        label: "Change Requests",
        icon: "edit",
        anyOf: ["employee.details.request.read.all"],
      },
    ],
  },
  {
    title: "Time & Leave",
    items: [
      {
        href: "/dashboard/attendance",
        label: "Attendance",
        icon: "clock",
        anyOf: ["attendance.read"],
      },
      {
        href: "/dashboard/leave",
        label: "Leave",
        icon: "leave",
        anyOf: ["leave.apply", "leave.review"],
      },
      { href: "/dashboard/holidays", label: "Holidays", icon: "calendar", anyOf: [] },
    ],
  },
  {
    title: "Payroll",
    items: [
      {
        href: "/dashboard/payroll",
        label: "Payroll",
        icon: "wallet",
        anyOf: ["payroll.manage", "payroll.read.self"],
      },
    ],
  },
  {
    title: "Administration",
    items: [
      {
        href: "/dashboard/departments",
        label: "Departments",
        icon: "building",
        anyOf: ["department.manage"],
      },
      {
        href: "/dashboard/designations",
        label: "Designations",
        icon: "badge",
        anyOf: ["designation.manage"],
      },
      {
        href: "/dashboard/leave-types",
        label: "Leave Types",
        icon: "list",
        anyOf: ["leave.type.manage"],
      },
      {
        href: "/dashboard/users",
        label: "User Accounts",
        icon: "key",
        anyOf: ["user.manage"],
      },
      {
        href: "/dashboard/settings",
        label: "Settings",
        icon: "settings",
        anyOf: ["settings.manage"],
      },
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
  const [sidebarExpanded, setSidebarExpanded] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Keep the single Super Admin session alive while the dashboard is in use.
  useEffect(() => {
    if (user.role !== "SUPER_ADMIN") return;

    let stopped = false;

    async function heartbeat() {
      try {
        const response = await fetch("/api/auth/super-admin-heartbeat", {
          method: "POST",
          cache: "no-store",
        });

        if (!stopped && response.status === 401) {
          router.replace("/?session=expired");
          router.refresh();
        }
      } catch {
        // A temporary network error is retried at the next heartbeat.
      }
    }

    void heartbeat();

    const interval = window.setInterval(() => {
      void heartbeat();
    }, 60 * 1000);

    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
  }, [user.role, router]);

  const allowed = (item: NavItem) =>
    item.anyOf.length === 0 ||
    item.anyOf.some((permission) => user.permissions.includes(permission));

  const myProfileHref =
    user.employeeId && !user.permissions.includes("employee.read.all")
      ? `/dashboard/employees/${user.employeeId}`
      : null;

  const sections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: [
      ...section.items.filter(allowed),
      ...(section.title === "People" && myProfileHref
        ? [
            {
              href: myProfileHref,
              label: "My Profile",
              icon: "user" as const,
              anyOf: [],
            },
          ]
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

    return pathname.startsWith(href) && pathname !== myProfileHref;
  }

  function renderNavigation(compact: boolean) {
    const expanded = compact && sidebarExpanded;

    return (
      <nav
        className="flex flex-col gap-5"
        aria-label="Main navigation"
      >
        {sections.map((section) => (
          <div key={section.title}>
            {(!compact || expanded) && (
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                {section.title}
              </p>
            )}

            {compact && !expanded && (
              <p className="sr-only">{section.title}</p>
            )}

            <ul className="flex flex-col gap-0.5">
              {section.items.map((item) => {
                const active = isActive(item.href);

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      aria-current={active ? "page" : undefined}
                      title={!expanded && compact ? item.label : undefined}
                      className={`flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm transition-colors duration-200 ${
                        active
                          ? "bg-white/10 font-medium text-white shadow-[inset_2px_0_0_0_#93c5fd]"
                          : "text-slate-300 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      <Icon
                        name={item.icon}
                        className="h-4.5 w-4.5 shrink-0 opacity-90"
                      />

                      <span
                        className={
                          compact
                            ? `whitespace-nowrap transition-opacity duration-150 ${
                                expanded
                                  ? "visible opacity-100"
                                  : "invisible w-0 opacity-0"
                              }`
                            : "whitespace-nowrap"
                        }
                      >
                        {item.label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    );
  }

  const mobileBrand = (
    <Link href="/dashboard" className="flex items-center gap-3 px-3">
      <Image src="/eag-mark-white.png" alt="" width={40} height={40} />

      <span>
        <span className="block text-sm font-semibold leading-tight text-white">
          EAG Softwares
        </span>
        <span className="block text-xs text-slate-400">
          Human Resources
        </span>
      </span>
    </Link>
  );

  return (
    <CurrentUserProvider user={user}>
      <div className="min-h-screen lg:pl-16">

        {/* Desktop sidebar */}
        <aside
          onMouseEnter={() => setSidebarExpanded(true)}
          onMouseLeave={() => setSidebarExpanded(false)}
          className={`fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden border-r border-blue-900 bg-blue-800 transition-[width] duration-200 ease-in-out lg:flex ${
            sidebarExpanded ? "w-64" : "w-16"
          }`}
          aria-label="Main sidebar"
        >
          {/* EAG logo */}
          <div
            className={`flex h-16 shrink-0 items-center border-b border-white/10 ${
              sidebarExpanded ? "justify-start px-3" : "justify-center"
            }`}
          >
            <Link
              href="/dashboard"
              title="EAG Softwares"
              aria-label="EAG Softwares - Dashboard"
              className="flex h-10 w-10 shrink-0 items-center justify-center"
            >
              <Image src="/eag-mark-white.png" alt="" width={40} height={40} priority />
            </Link>

            <span
              className={`ml-3 whitespace-nowrap text-sm font-semibold text-white transition-opacity duration-150 ${
                sidebarExpanded
                  ? "visible opacity-100"
                  : "invisible w-0 opacity-0"
              }`}
            >
              EAG Softwares
            </span>
          </div>

          {/* Desktop navigation */}
          <div className="sidebar-scroll flex-1 overflow-y-auto overflow-x-hidden px-2 py-5">
            {renderNavigation(true)}
          </div>

          {/* Sidebar footer */}
          <div className="h-11 shrink-0 border-t border-white/10" />
        </aside>

        {/* Mobile sidebar */}
        {menuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <button
              type="button"
              aria-label="Close navigation"
              className="order-2 flex-1 bg-slate-900/40"
              onClick={() => setMenuOpen(false)}
            />

            <aside className="flex w-72 max-w-[85%] flex-col bg-blue-800">
              <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-2">
                {mobileBrand}
              </div>

              <div className="sidebar-scroll flex-1 overflow-y-auto px-3 py-6">
                {renderNavigation(false)}
              </div>
            </aside>
          </div>
        )}

        {/* Top bar */}
        <header className="sticky top-0 z-20 h-16 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex h-full items-center justify-between gap-4 px-4 sm:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="rounded-md border border-slate-300 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
                aria-label="Open navigation"
              >
                <Icon name="menu" />
              </button>

              <span className="text-sm font-semibold text-slate-900 lg:hidden">
                EAG Softwares HRMS
              </span>
            </div>

            <div className="flex items-center gap-4">
              <Link
                href="/dashboard/account"
                title="My Account"
                className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1 transition hover:bg-slate-100"
              >
                <div className="hidden text-right sm:block">
                  <p className="text-sm font-medium leading-tight text-slate-900">
                    {user.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {ROLE_LABELS[user.role]}
                  </p>
                </div>

                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700 ring-1 ring-slate-200">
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
                <Icon name="logout" className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {loggingOut ? "Signing out..." : "Sign out"}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="min-w-0">{children}</main>
      </div>
    </CurrentUserProvider>
  );
}
