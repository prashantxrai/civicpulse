import React from 'react';
import { STATUS_LABELS } from '@/lib/api';

export function SeverityBadge({ severity }: { severity: string }) {
  const styles: Record<string, { pill: string; dot: string; label: string }> = {
    critical: {
      pill: 'border-[#ff453a]/40 bg-[#ff453a]/20 text-[#ffd3d0]',
      dot: 'bg-[#ff453a]',
      label: 'Critical',
    },
    high: {
      pill: 'border-[#ff9f0a]/40 bg-[#ff9f0a]/20 text-[#ffe6be]',
      dot: 'bg-[#ff9f0a]',
      label: 'High',
    },
    medium: {
      pill: 'border-[#64d2ff]/40 bg-[#0a84ff]/20 text-[#d8f3ff]',
      dot: 'bg-[#64d2ff]',
      label: 'Medium',
    },
    low: {
      pill: 'border-white/20 bg-white/10 text-white/80',
      dot: 'bg-white/60',
      label: 'Low',
    },
  };
  const cfg = styles[severity] || styles.medium;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-md whitespace-nowrap ${cfg.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {cfg.label}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, { pill: string; dot: string }> = {
    reported: { pill: 'border-white/20 bg-white/10 text-white/85', dot: 'bg-white/60' },
    triaged: { pill: 'border-[#64d2ff]/35 bg-[#0a84ff]/18 text-[#d8f3ff]', dot: 'bg-[#64d2ff]' },
    assigned: { pill: 'border-[#64d2ff]/35 bg-[#0a84ff]/18 text-[#d8f3ff]', dot: 'bg-[#0a84ff]' },
    in_progress: { pill: 'border-[#ff9f0a]/35 bg-[#ff9f0a]/18 text-[#ffe6be]', dot: 'bg-[#ff9f0a]' },
    resolved_pending_verification: {
      pill: 'border-[#ff9f0a]/40 bg-[#ff9f0a]/22 text-[#fff0d4]',
      dot: 'bg-[#ff9f0a]',
    },
    verified_resolved: {
      pill: 'border-[#30d158]/40 bg-[#30d158]/20 text-[#d4f9dd]',
      dot: 'bg-[#30d158]',
    },
    reopened: { pill: 'border-[#ff453a]/40 bg-[#ff453a]/20 text-[#ffd3d0]', dot: 'bg-[#ff453a]' },
  };
  const cfg = styles[status] || styles.reported;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-md whitespace-nowrap ${cfg.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {STATUS_LABELS[status] || status}
    </span>
  );
}
