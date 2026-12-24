import React from 'react';
import { STATUS_LABELS } from '@/lib/api';

export function SeverityBadge({ severity }: { severity: string }) {
  const styles: Record<string, { pill: string; dot: string; label: string }> = {
    critical: {
      pill: 'border-rose-500/30 bg-rose-50 text-rose-700',
      dot: 'bg-rose-600',
      label: 'Critical',
    },
    high: {
      pill: 'border-[#ff4f00]/30 bg-orange-50 text-[#c23b00]',
      dot: 'bg-[#ff4f00]',
      label: 'High',
    },
    medium: {
      pill: 'border-sky-500/30 bg-sky-50 text-sky-700',
      dot: 'bg-sky-600',
      label: 'Medium',
    },
    low: {
      pill: 'border-slate-300 bg-slate-100 text-slate-700',
      dot: 'bg-slate-500',
      label: 'Low',
    },
  };
  const cfg = styles[severity] || styles.medium;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${cfg.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {cfg.label}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, { pill: string; dot: string }> = {
    reported: { pill: 'border-slate-300 bg-slate-100 text-slate-700', dot: 'bg-slate-500' },
    triaged: { pill: 'border-cyan-600/30 bg-cyan-50 text-cyan-800', dot: 'bg-cyan-600' },
    assigned: { pill: 'border-blue-600/30 bg-blue-50 text-blue-800', dot: 'bg-blue-600' },
    in_progress: { pill: 'border-amber-600/30 bg-amber-50 text-amber-800', dot: 'bg-amber-600' },
    resolved_pending_verification: {
      pill: 'border-amber-600/35 bg-amber-50 text-amber-900',
      dot: 'bg-amber-600',
    },
    verified_resolved: {
      pill: 'border-emerald-600/30 bg-emerald-50 text-emerald-800',
      dot: 'bg-emerald-600',
    },
    reopened: { pill: 'border-rose-500/30 bg-rose-50 text-rose-700', dot: 'bg-rose-600' },
  };
  const cfg = styles[status] || styles.reported;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${cfg.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {STATUS_LABELS[status] || status}
    </span>
  );
}
