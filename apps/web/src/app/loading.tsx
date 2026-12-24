import React from 'react';

export default function LoadingSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 pt-28 pb-16 sm:px-8">
      <div className="h-8 w-64 animate-pulse rounded-xl bg-white/10" />
      <div className="h-4 w-96 max-w-full animate-pulse rounded-lg bg-white/[0.06]" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((k) => (
          <div
            key={k}
            className="h-28 animate-pulse rounded-2xl border border-[#e8b48a]/15 bg-white/[0.04]"
          />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-3xl border border-[#e8b48a]/15 bg-white/[0.03]" />
    </div>
  );
}
