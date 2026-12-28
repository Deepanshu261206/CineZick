export function LoadingSkeleton() {
  return (
    <div className="pb-10" aria-busy="true" aria-label="Loading catalog metadata">
      {/* Hero skeleton */}
      <div className="relative flex min-h-[calc(78vh-4rem)] w-full items-end overflow-hidden bg-[#101116] pt-12 sm:min-h-[calc(82vh-4rem)] lg:min-h-[calc(84vh-4rem)] max-h-[780px]">
        <div className="skeleton-shimmer absolute inset-0 opacity-60" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101116] via-[#101116]/60 to-[#101116]/35" />
        <div className="relative z-10 mx-auto w-full max-w-[1440px] px-5 pb-14 sm:px-8 sm:pb-16 lg:px-12 lg:pb-20">
          <div className="max-w-2xl space-y-4">
            <div className="skeleton-shimmer h-3.5 w-40 rounded" />
            <div className="skeleton-shimmer h-14 w-3/4 rounded-lg" />
            <div className="skeleton-shimmer h-4 w-64 rounded" />
            <div className="space-y-2 pt-2">
              <div className="skeleton-shimmer h-4 w-full max-w-lg rounded" />
              <div className="skeleton-shimmer h-4 w-4/5 max-w-md rounded" />
            </div>
            <div className="flex gap-3 pt-4">
              <div className="h-11 w-36 rounded-lg bg-[#647CFF]/25" />
              <div className="skeleton-shimmer h-11 w-40 rounded-lg border border-white/[0.08]" />
            </div>
          </div>
        </div>
      </div>

      {/* Category row skeletons */}
      <div className="mt-12 space-y-14 sm:mt-14 sm:space-y-16">
        {[0, 1, 2].map((row) => (
          <div key={row} className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12">
            <div className="mb-5 flex items-center justify-between">
              <div className="skeleton-shimmer h-7 w-44 rounded" />
              <div className="skeleton-shimmer h-4 w-20 rounded" />
            </div>
            <div className="flex gap-4 overflow-hidden sm:gap-5">
              {[0, 1, 2, 3, 4, 5].map((card) => (
                <div
                  key={card}
                  className="w-[44vw] max-w-[196px] min-w-[152px] shrink-0 sm:w-[190px] lg:w-[208px] lg:max-w-none"
                >
                  <div className="skeleton-shimmer aspect-[2/3] w-full rounded-xl border border-white/[0.06]" />
                  <div className="skeleton-shimmer mt-3 h-4 w-3/4 rounded" />
                  <div className="skeleton-shimmer mt-1.5 h-3 w-1/2 rounded" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DetailLoadingSkeleton() {
  return (
    <div className="pb-10" aria-busy="true" aria-label="Loading title details">
      {/* Backdrop shimmer */}
      <div className="relative h-[52vh] min-h-[340px] max-h-[560px] w-full overflow-hidden bg-[#101116]">
        <div className="skeleton-shimmer absolute inset-0 opacity-70" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101116] via-[#101116]/60 to-[#101116]/35" />
      </div>

      {/* Main detail content skeleton */}
      <div className="relative z-10 mx-auto -mt-36 max-w-[1440px] px-5 sm:-mt-44 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-[240px_1fr] lg:grid-cols-[280px_1fr] lg:gap-12">
          <div className="mx-auto w-[200px] sm:w-[220px] md:mx-0 md:w-full">
            <div className="skeleton-shimmer aspect-[2/3] w-full rounded-2xl border border-white/[0.08] shadow-2xl shadow-black/45" />
          </div>

          <div className="flex flex-col pt-2 md:pt-20">
            <div className="flex flex-wrap gap-2">
              <div className="h-6 w-24 rounded-md bg-[#647CFF]/20" />
              <div className="skeleton-shimmer h-6 w-16 rounded-md" />
              <div className="skeleton-shimmer h-6 w-24 rounded-md" />
            </div>
            <div className="skeleton-shimmer mt-3 h-12 w-3/4 max-w-md rounded-lg" />
            <div className="skeleton-shimmer mt-3 h-4 w-56 rounded" />
            <div className="skeleton-shimmer mt-5 h-4 w-64 rounded" />
            <div className="mt-7 flex gap-3">
              <div className="h-11 w-36 rounded-lg bg-[#647CFF]/25" />
              <div className="skeleton-shimmer h-11 w-28 rounded-lg border border-white/[0.08]" />
            </div>

            <div className="mt-9 space-y-2.5 border-t border-[#262936]/80 pt-7">
              <div className="skeleton-shimmer h-5 w-24 rounded" />
              <div className="skeleton-shimmer h-4 w-full max-w-2xl rounded" />
              <div className="skeleton-shimmer h-4 w-11/12 max-w-xl rounded" />
              <div className="skeleton-shimmer h-4 w-2/3 max-w-md rounded" />
            </div>

            <div className="mt-8 border-t border-[#262936]/80 pt-7">
              <div className="skeleton-shimmer h-5 w-16 rounded" />
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-[#191B23]/70 p-2.5"
                  >
                    <div className="skeleton-shimmer h-12 w-12 shrink-0 rounded-full sm:h-14 sm:w-14" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="skeleton-shimmer h-3.5 w-3/4 rounded" />
                      <div className="skeleton-shimmer h-3 w-1/2 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
