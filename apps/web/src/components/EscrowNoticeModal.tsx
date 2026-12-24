'use client';

import React from 'react';
import { Download, Printer, ShieldAlert, X } from 'lucide-react';
import type { CivicReport, ContractorMetric } from '@/lib/api';

interface EscrowNoticeModalProps {
  contractor: ContractorMetric;
  breachReports: CivicReport[];
  cityScope: string;
  onClose: () => void;
}

export function EscrowNoticeModal({
  contractor,
  breachReports,
  cityScope,
  onClose,
}: EscrowNoticeModalProps) {
  const noticeId = `ESC-${new Date().getFullYear()}-${contractor.contractor_name.slice(0, 3).toUpperCase()}-${contractor.warranty_breaches}`;
  const issuedAt = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const totalHeldInr =
    breachReports.reduce((s, r) => s + (r.repair_cost_inr ?? 0), 0) || contractor.total_budget_inr;

  const buildPlainBrief = () => {
    const lines = [
      'CIVICPULSE MUNICIPAL AUDIT & DEFECT ESCROW ORDER',
      `Notice Reference : ${noticeId}`,
      `Issued Timestamp : ${issuedAt}`,
      `Jurisdiction     : ${cityScope === 'all' ? 'Multi-City Consortium (BBMP / PMC / IMC)' : cityScope.toUpperCase()}`,
      `Empaneled Vendor : ${contractor.contractor_name}`,
      `Escrow Frozen    : INR ${totalHeldInr.toLocaleString('en-IN')}`,
      `Warranty Clause  : 180-Day Defect Liability / 45m Spatial Recurrence Lock`,
      '',
      'TRIGGERED BREACH TICKETS:',
      ...breachReports.map(
        (r, i) =>
          `${i + 1}. ${r.ticket_code} | ${r.ward_name} (${r.city || 'Bengaluru'}) | Recurred near ${r.warranty_parent_code || 'prior repair'} | GPS ${r.lat.toFixed(5)}, ${r.lng.toFixed(5)} | Hold INR ${(r.repair_cost_inr ?? 0).toLocaleString('en-IN')} | Urgency ${r.urgency_score}/100`
      ),
      '',
      'Directive: Contractor escrow disbursement remains automatically frozen until site remediation passes AI Before/After verification delta and citizen sign-off.',
    ];
    return lines.join('\n');
  };

  const handleDownloadBrief = () => {
    const blob = new Blob([buildPlainBrief()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${noticeId}-escrow-freeze-notice.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Official Escrow Hold Notice"
    >
      <div className="vg-panel-strong relative max-h-[90vh] w-full max-w-2xl overflow-y-auto border-rose-500/35 p-4 sm:p-8 print:max-h-none print:border-slate-300 print:bg-white print:text-slate-950">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close escrow notice"
          className="absolute top-4 right-4 cursor-pointer rounded-full bg-slate-100 p-2 text-slate-700 hover:bg-slate-200 print:hidden"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-start gap-3 border-b border-slate-900/10 pb-4 pr-12 print:border-slate-300">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="break-words font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-rose-600">
              Official Escrow Freeze Order · {noticeId}
            </p>
            <h3 className="mt-1 break-words font-display text-lg font-bold text-slate-900 sm:text-xl">
              {contractor.contractor_name}
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Issued {issuedAt} · Automatic 180-Day Defect Warranty Enforcement
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="vg-cell p-3">
            <p className="text-[11px] text-slate-500">Escrow Held</p>
            <p className="mt-1 font-mono text-lg font-bold text-rose-600">
              ₹{totalHeldInr.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="vg-cell p-3">
            <p className="text-[11px] text-slate-500">Warranty Breaches</p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900">
              {contractor.warranty_breaches} Repeat Defect(s)
            </p>
          </div>
          <div className="oled-screen col-span-2 p-3 sm:col-span-1">
            <p className="text-[11px] text-slate-400">Standing</p>
            <p className="mt-1 font-mono text-sm font-semibold text-[#ff6b2b]">
              PAYMENT FROZEN
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-700">
            Spatial &amp; Visual Proof Evidence ({breachReports.length} Flagged Work Orders)
          </p>
          {breachReports.length === 0 ? (
            <p className="rounded-xl border border-slate-900/10 p-3 text-xs text-slate-600">
              Escrow hold flagged from cumulative contractor defect ledger metrics.
            </p>
          ) : (
            breachReports.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-rose-500/25 bg-rose-50/80 p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-slate-900">
                    {r.ticket_code} · {r.ward_name} ({r.city || 'Bengaluru'})
                  </span>
                  <span className="font-mono font-semibold text-rose-700">
                    ₹{(r.repair_cost_inr ?? 0).toLocaleString('en-IN')} Held
                  </span>
                </div>
                <p className="mt-1 text-slate-700">{r.title}</p>
                <p className="mt-1 font-mono text-[11px] text-slate-500">
                  Recurred within 45 m of {r.warranty_parent_code || 'prior closed ticket'} · GPS{' '}
                  {r.lat.toFixed(5)}, {r.lng.toFixed(5)} · AI Urgency {r.urgency_score}/100
                </p>
              </div>
            ))
          )}
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-600">
          Pursuant to CivicPulse Municipal Contract Defect Liability Terms, escrow payout remains
          frozen until the vendor completes remediation at zero extra municipal cost, verified by
          post-repair Vision AI delta and citizen closure confirmation.
        </p>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:gap-2.5 print:hidden">
          <button
            type="button"
            onClick={handleDownloadBrief}
            className="vg-btn-glass w-full justify-center whitespace-normal text-center text-xs sm:w-auto"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            Download Official Notice (.txt)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="vg-btn-primary w-full justify-center whitespace-normal text-center text-xs sm:w-auto"
          >
            <Printer className="h-3.5 w-3.5 shrink-0" />
            Print / Save as PDF
          </button>
        </div>
      </div>
    </div>
  );
}
