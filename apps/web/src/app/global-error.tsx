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
      <body className="flex min-h-screen items-center justify-center bg-[#150b04] px-6 text-white">
        <div className="max-w-md space-y-4 rounded-3xl border border-[#e8b48a]/30 bg-[#1f1208] p-8 text-center">
          <h1 className="text-xl font-bold">CivicPulse System Recovery</h1>
          <p className="text-xs text-white/70">
            {error.message || 'A root rendering exception interrupted the workspace.'}
          </p>
          <button
            type="button"
            onClick={reset}
            className="cursor-pointer rounded-full bg-[#e8b48a] px-5 py-2.5 text-xs font-semibold text-[#2a1406]"
          >
            Reload Application
          </button>
        </div>
      </body>
    </html>
  );
}
