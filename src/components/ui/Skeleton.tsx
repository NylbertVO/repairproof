export function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-xl bg-gradient-to-r from-[#193924]/70 via-[#2C543A]/45 to-[#193924]/70 border border-white/[0.06] ${className}`}
    />
  );
}

export function KpiGridSkeleton() {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3" aria-label="Loading metrics">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-[#0B1B11]/65 backdrop-blur-xl border border-white/10 p-4 space-y-3"
        >
          <SkeletonBlock className="h-3.5 w-24" />
          <SkeletonBlock className="h-7 w-16" />
          <SkeletonBlock className="h-3 w-28" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div
      className="rounded-2xl bg-[#0B1B11]/65 backdrop-blur-xl border border-white/10 divide-y divide-white/[0.08] overflow-hidden"
      aria-label="Loading records"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            <SkeletonBlock className="h-4 w-44" />
            <SkeletonBlock className="h-3 w-64 max-w-full" />
          </div>
          <SkeletonBlock className="h-6 w-20 rounded-full shrink-0" />
          <SkeletonBlock className="h-4 w-16 hidden sm:block shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Loading cards">
      {Array.from({ length: cards }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-[#0B1B11]/65 backdrop-blur-xl border border-white/10 p-5 space-y-4"
        >
          <div className="flex items-center gap-3">
            <SkeletonBlock className="w-10 h-10 rounded-full shrink-0" />
            <div className="space-y-2 flex-1">
              <SkeletonBlock className="h-4 w-32" />
              <SkeletonBlock className="h-3 w-24" />
            </div>
          </div>
          <SkeletonBlock className="h-14 w-full" />
          <SkeletonBlock className="h-8 w-full" />
        </div>
      ))}
    </div>
  );
}
