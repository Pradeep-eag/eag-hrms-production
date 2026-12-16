export default function Loading() {
  return (
    <div className="animate-pulse space-y-6 p-4 sm:p-8" role="status">
      <span className="sr-only">Loading…</span>

      <div className="space-y-2">
        <div className="h-7 w-48 rounded bg-slate-200" />
        <div className="h-4 w-80 max-w-full rounded bg-slate-200" />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-lg bg-slate-200" />
        ))}
      </div>

      <div className="h-64 rounded-lg bg-slate-200" />
    </div>
  );
}