'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[CivicPulse Boundary]', error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[72vh] max-w-xl flex-col items-center justify-center px-6 pt-24 pb-16 text-center">
      <div className="vg-panel-strong w-full space-y-4 p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-50 text-rose-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Temporary Interface Fault
        </h1>
        <p className="text-xs leading-relaxed text-slate-600">
          {error.message || 'An unexpected view error occurred while rendering this route.'}
        </p>
        {error.digest && (
          <p className="font-mono text-[11px] font-semibold text-[#ff4f00]">
            Trace ID: {error.digest}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button type="button" onClick={reset} className="vg-btn-primary text-xs">
            <RotateCcw className="h-3.5 w-3.5" />
            Retry View
          </button>
          <Link href="/" className="vg-btn-glass text-xs">
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
