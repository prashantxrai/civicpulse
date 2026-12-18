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
      <div className="vg-panel-strong relative max-h-[90vh] w-full max-w-2xl overflow-y-auto border-rose-400/40 p-6 sm:p-8 print:max-h-none print:border-slate-300 print:bg-white print:text-slate-950">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close escrow notice"
          className="absolute top-4 right-4 cursor-pointer rounded-full bg-white/10 p-2 text-white/80 hover:bg-white/20 print:hidden"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-start gap-3 border-b border-white/12 pb-4 print:border-slate-300">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300 print:bg-rose-100 print:text-rose-700">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-rose-300 print:text-rose-700">
              Official Escrow Freeze Order · {noticeId}
            </p>
            <h3 className="mt-1 font-display text-xl font-bold text-white print:text-slate-950">
              {contractor.contractor_name}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400 print:text-slate-600">
              Issued {issuedAt} · Automatic 180-Day Defect Warranty Enforcement
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 print:border-slate-200">
            <p className="text-[11px] text-slate-400 print:text-slate-600">Escrow Held</p>
            <p className="mt-1 font-mono text-lg font-bold text-rose-300 print:text-rose-700">
              ₹{totalHeldInr.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 print:border-slate-200">
            <p className="text-[11px] text-slate-400 print:text-slate-600">Warranty Breaches</p>
            <p className="mt-1 font-mono text-lg font-bold text-white print:text-slate-950">
              {contractor.warranty_breaches} Repeat Defect(s)
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-white/10 bg-white/[0.04] p-3 sm:col-span-1 print:border-slate-200">
            <p className="text-[11px] text-slate-400 print:text-slate-600">Standing</p>
            <p className="mt-1 font-mono text-sm font-semibold text-rose-300 print:text-rose-700">
              PAYMENT FROZEN
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-300 print:text-slate-700">
            Spatial &amp; Visual Proof Evidence ({breachReports.length} Flagged Work Orders)
          </p>
          {breachReports.length === 0 ? (
            <p className="rounded-xl border border-white/10 p-3 text-xs text-slate-300">
              Escrow hold flagged from cumulative contractor defect ledger metrics.
            </p>
          ) : (
            breachReports.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-rose-400/25 bg-rose-500/[0.07] p-3.5 text-xs print:border-slate-300 print:bg-slate-50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-white print:text-slate-950">
                    {r.ticket_code} · {r.ward_name} ({r.city || 'Bengaluru'})
                  </span>
                  <span className="font-mono text-rose-300 print:text-rose-700">
                    ₹{(r.repair_cost_inr ?? 0).toLocaleString('en-IN')} Held
                  </span>
                </div>
                <p className="mt-1 text-slate-300 print:text-slate-700">{r.title}</p>
                <p className="mt-1 font-mono text-[11px] text-slate-400 print:text-slate-600">
                  Recurred within 45 m of {r.warranty_parent_code || 'prior closed ticket'} · GPS{' '}
                  {r.lat.toFixed(5)}, {r.lng.toFixed(5)} · AI Urgency {r.urgency_score}/100
                </p>
              </div>
            ))
          )}
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-400 print:text-slate-700">
          Pursuant to CivicPulse Municipal Contract Defect Liability Terms, escrow payout remains
          frozen until the vendor completes remediation at zero extra municipal cost, verified by
          post-repair Vision AI delta and citizen closure confirmation.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 print:hidden">
          <button type="button" onClick={handleDownloadBrief} className="vg-btn-glass text-xs">
            <Download className="h-3.5 w-3.5" />
            Download Official Notice (.txt)
          </button>
          <button type="button" onClick={() => window.print()} className="vg-btn-primary text-xs">
            <Printer className="h-3.5 w-3.5" />
            Print / Save as PDF
          </button>
        </div>
      </div>
    </div>
  );
}
