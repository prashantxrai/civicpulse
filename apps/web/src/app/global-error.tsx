'use client';

import React from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#f4f7f6] px-6 text-slate-900">
        <div className="max-w-md space-y-4 rounded-3xl border border-emerald-400/30 bg-[#0b2b26] p-8 text-center text-white shadow-2xl">
          <h1 className="text-xl font-bold">CivicPulse System Recovery</h1>
          <p className="text-xs text-emerald-100/80">
            {error.message || 'A root rendering exception interrupted the workspace.'}
          </p>
          <button
            type="button"
            onClick={reset}
            className="cursor-pointer rounded-full bg-[#ff4f00] px-5 py-2.5 text-xs font-semibold text-white shadow-md"
          >
            Reload Application
          </button>
        </div>
      </body>
    </html>
  );
}
