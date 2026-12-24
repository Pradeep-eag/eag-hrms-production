import { Icon } from "@/components/icons";
// Small shared UI building blocks used across the dashboard pages.
// The look is intentionally restrained: navy accents, thin borders, little colour.

export const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-xs outline-none transition focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50 disabled:text-slate-500";

export const primaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-md bg-blue-800 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800 disabled:cursor-not-allowed disabled:opacity-50";

export const secondaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50";

export const dangerButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-md border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 shadow-xs transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50";

  export function LoadingIndicator({
  label = "Loading...",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-center gap-3 text-sm text-slate-500 ${className}`}
    >
      <svg
        className="h-5 w-5 animate-spin text-blue-800"
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
        />
      </svg>

      <span>{label}</span>
    </div>
  );
}

export function PageContainer({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className={`mx-auto w-full ${
        wide ? "max-w-[1440px]" : "max-w-7xl"
      } px-4 py-8 sm:px-8`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}

export function Card({
  title,
  actions,
  children,
  className = "",
}: {
  title?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`bg-white rounded-lg border border-slate-200 shadow-xs ${className}`}>
      {(title || actions) && (
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {title && <h2 className="text-[15px] font-semibold text-slate-800">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  tone?: "default" | "green" | "amber" | "red";
}) {
  // A thin coloured bar marks the tone; the number itself stays neutral
  const barClass = {
    default: "bg-blue-800",
    green: "bg-emerald-600",
    amber: "bg-amber-500",
    red: "bg-red-600",
  }[tone];

  return (
    <div className="relative overflow-hidden bg-white rounded-lg border border-slate-200 shadow-xs px-5 py-4">
      <span className={`absolute inset-y-0 left-0 w-1 ${barClass}`} aria-hidden />
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
    </div>
  );
}

export function Alert({
  tone,
  children,
}: {
  tone: "error" | "success" | "info";
  children: React.ReactNode;
}) {
  const toneClass = {
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    info: "border-blue-200 bg-blue-50 text-blue-800",
  }[tone];

  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-md border px-4 py-2.5 text-sm ${toneClass}`}>
      {children}
    </div>
  );
}

// Shown when a list or card has nothing in it yet
export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-800">
        <Icon name="inbox" />
      </span>
      <p className="max-w-sm text-sm text-slate-500">{children}</p>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const toneClass = ["Active", "Present", "Approved", "Published"].includes(status)
    ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
    : ["On Notice Period", "Pending", "Leave", "Draft"].includes(status)
      ? "bg-amber-50 text-amber-800 ring-amber-600/25"
      : ["Absent", "Rejected"].includes(status)
        ? "bg-red-50 text-red-700 ring-red-600/20"
        : "bg-slate-50 text-slate-600 ring-slate-500/20";

  return (
    <span className={`inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${toneClass}`}>
      {status}
    </span>
  );
}

export function Field({
  label,
  htmlFor,
  required,
  error,
  className = "",
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-700 mb-1.5">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}

export function DetailItem({
  label,
  value,
  className = "",
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-medium text-slate-900 break-words">{value || "—"}</p>
    </div>
  );
}

export function formatDate(date?: string | Date | null) {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// For <input type="date"> values
export function toDateInput(date?: string | null) {
  return date ? new Date(date).toISOString().slice(0, 10) : "";
}
