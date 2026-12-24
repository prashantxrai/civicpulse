'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  FileCheck2,
  RotateCcw,
  ShieldCheck,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { BeforeAfterCompare } from '@/components/BeforeAfterCompare';
import { CivicMap } from '@/components/CivicMap';
import { TicketRepairBlueprintCard } from '@/components/CyanotypeBlueprint';
import { SeverityBadge, StatusBadge } from '@/components/StatusBadge';
import {
  apiFetch,
  CATEGORY_LABELS,
  formatRelativeTime,
  type CivicReport,
  type ReportEvent,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function ReportDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [report, setReport] = useState<CivicReport | null>(null);
  const [events, setEvents] = useState<ReportEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [submittingVerify, setSubmittingVerify] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    if (!params?.id) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ report: CivicReport; events: ReportEvent[] }>(
        `/api/reports/${params.id}`
      );
      setReport(res.report);
      setEvents(res.events);
    } finally {
      setLoading(false);
    }
  }, [params?.id]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleUpvote = async () => {
    if (!report) return;
    if (!user) {
      setError('Please sign in at /login to confirm or upvote civic tickets.');
      return;
    }
    const res = await apiFetch<{ report: CivicReport }>(`/api/reports/${report.id}/upvote`, {
      method: 'POST',
    });
    setReport(res.report);
    loadReport();
  };

  const handleCitizenVerify = async (approved: boolean) => {
    if (!report) return;
    if (!user) {
      setError('Please sign in with the reporter or authority account at /login to verify closure.');
      return;
    }
    setSubmittingVerify(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ report: CivicReport }>(`/api/reports/${report.id}/verify`, {
        method: 'POST',
        body: JSON.stringify({
          approved,
          feedback:
            feedback.trim() ||
            (approved
              ? 'Confirmed repaired on-site, clean and safe now.'
              : 'Issue still persists on-site, please re-inspect.'),
        }),
      });
      setReport(res.report);
      setMessage(
        approved
          ? 'Resolution verified and closed (+20 civic score).'
          : 'Ticket reopened and returned to dispatch.'
      );
      loadReport();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit verification decision');
    } finally {
      setSubmittingVerify(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 pt-28 text-center text-sm text-slate-500">
        Loading incident…
      </div>
    );
  }

  if (!report) {
    return (
      <div className="mx-auto max-w-6xl px-4 pt-28 text-center">
        <p className="text-lg font-bold text-slate-900">Report not found</p>
        <Link href="/" className="vg-btn-glass mt-4 inline-flex">
          Return to map
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1320px] space-y-6 px-4 pt-24 pb-28 sm:px-6 md:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="vg-btn-glass min-h-9 px-4 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to map
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/audit/ledger?report_id=${encodeURIComponent(report.id)}&format=rti`}
            className="vg-btn-glass min-h-9 px-3.5 text-xs font-semibold text-[#0b2b26]"
          >
            <FileCheck2 className="h-3.5 w-3.5 text-[#ff4f00]" />
            RTI Dossier (.TXT)
          </a>
          <button type="button" onClick={handleUpvote} className="vg-btn-glass min-h-9 px-4 text-xs">
            <ThumbsUp className="h-3.5 w-3.5 text-sky-600" />
            Upvote (<span className="font-mono">{report.upvotes}</span>)
          </button>
          {user?.role === 'authority' && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await apiFetch(`/api/reports/${report.id}`, { method: 'DELETE' });
                  router.push('/dashboard');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to delete record');
                }
              }}
              className="vg-btn-glass min-h-9 border-rose-500/35 px-3.5 text-xs text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Record
            </button>
          )}
        </div>
      </div>

      {/* Main Incident Porcelain Card */}
      <section className="vg-panel p-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-xs font-bold text-[#ff4f00]">{report.ticket_code}</span>
          <SeverityBadge severity={report.severity} />
          <StatusBadge status={report.status} />
          {report.cpgrams_ref && (
            <span className="rounded-full border border-emerald-500/30 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
              CPGRAMS: {report.cpgrams_ref}
            </span>
          )}
          <span className="ml-auto text-xs text-slate-500">
            Reported {formatRelativeTime(report.created_at)} by {report.reporter_name}
          </span>
        </div>

        <h1 className="mt-3 font-display text-2xl font-bold text-slate-950 sm:text-3xl">
          {report.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{report.description}</p>

        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-900/10 pt-4 text-xs sm:grid-cols-4">
          <div className="vg-cell p-3">
            <dt className="text-slate-500">Category</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {CATEGORY_LABELS[report.category] || report.category}
            </dd>
          </div>
          <div className="vg-cell p-3">
            <dt className="text-slate-500">Department</dt>
            <dd className="mt-1 font-semibold text-slate-900">{report.department}</dd>
          </div>
          <div className="vg-cell p-3">
            <dt className="text-slate-500">Ward</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {report.ward_name} ({report.ward_zone})
            </dd>
          </div>
          <div className="vg-cell p-3">
            <dt className="text-slate-500">Assigned engineer</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {report.assigned_worker_name || 'Pending dispatch'}
            </dd>
          </div>
        </dl>

        {(report.contractor_name || report.warranty_days || report.warranty_breach) && (
          <div
            className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
              report.warranty_breach
                ? 'border-rose-500/35 bg-rose-50 text-rose-900'
                : report.status === 'verified_resolved' && report.warranty_days
                  ? 'border-emerald-500/30 bg-emerald-50 text-emerald-900'
                  : 'border-slate-900/10 bg-slate-50 text-slate-700'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  report.warranty_breach
                    ? 'bg-rose-600'
                    : report.status === 'verified_resolved'
                      ? 'bg-emerald-600'
                      : 'bg-sky-600'
                }`}
              />
              <span className="font-bold text-slate-900">
                {report.warranty_breach
                  ? 'Warranty Breach · Payout Frozen'
                  : report.status === 'verified_resolved' && report.warranty_days
                    ? `${report.warranty_days}-Day Work Warranty Active`
                    : 'Assigned Work Order'}
              </span>
              {report.contractor_name && (
                <span className="text-slate-600">· Contractor: {report.contractor_name}</span>
              )}
              {report.warranty_parent_code && (
                <span className="font-mono font-semibold text-rose-700">
                  · Recurred near {report.warranty_parent_code}
                </span>
              )}
            </div>
            {report.repair_cost_inr != null && (
              <span className="font-mono font-bold text-slate-900">
                ₹{report.repair_cost_inr.toLocaleString('en-IN')}
                {report.warranty_breach ? ' Escrow Hold' : ' Budget'}
              </span>
            )}
          </div>
        )}
      </section>

      {error && (
        <div role="alert" className="vg-panel-strong border-rose-500/35 bg-rose-50 px-5 py-3.5 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {message && (
        <div role="status" className="spruce-deck border-emerald-400/35 px-5 py-3.5 text-sm text-emerald-200">
          {message}
        </div>
      )}

      {['reported', 'triaged', 'reopened'].includes(report.status) && (
        <div className="vg-panel flex flex-wrap items-center justify-between gap-3 border-[#ff4f00]/30 px-5 py-3.5 text-xs">
          <span className="text-slate-700">
            <strong className="text-[#ff4f00]">Next Pipeline Step:</strong> Dispatch a field engineer
            to this ticket in the live Authority Console.
          </span>
          <Link href="/dashboard" className="vg-btn-primary min-h-8 px-4 text-xs">
            Open Authority Dispatch →
          </Link>
        </div>
      )}

      {['assigned', 'in_progress'].includes(report.status) && (
        <div className="vg-panel flex flex-wrap items-center justify-between gap-3 border-amber-500/30 px-5 py-3.5 text-xs">
          <span className="text-slate-700">
            <strong className="text-amber-700">Next Pipeline Step:</strong> Crew assigned (
            {report.assigned_worker_name || 'Field Engineer'}). Upload an after-repair photo in Field
            Ops to trigger AI verification.
          </span>
          <Link href="/field" className="vg-btn-primary min-h-8 px-4 text-xs">
            Open Field Ops →
          </Link>
        </div>
      )}

      {report.status === 'resolved_pending_verification' && (
        <section className="spruce-deck border-emerald-400/35 p-6">
          <h2 className="text-lg font-bold text-white">
            Has this civic problem been resolved on site?
          </h2>
          <p className="mt-1 text-xs text-emerald-100/75">
            Inspect the before-and-after evidence below, then confirm closure or reopen the ticket.
          </p>

          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Optional verification note (surface leveled cleanly, safe now)…"
              className="vg-input flex-1"
            />
            <button
              type="button"
              disabled={submittingVerify}
              onClick={() => handleCitizenVerify(true)}
              className="vg-btn-primary"
            >
              <CheckCircle2 className="h-4 w-4" />
              Confirm resolved
            </button>
            <button
              type="button"
              disabled={submittingVerify}
              onClick={() => handleCitizenVerify(false)}
              className="vg-btn-glass border-rose-400/40 text-rose-200 hover:bg-rose-500/15"
            >
              <RotateCcw className="h-4 w-4" />
              Reopen
            </button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <BeforeAfterCompare
            beforeUrl={report.image_url}
            afterUrl={report.after_image_url}
            verification={report.verification_analysis}
          />

          <TicketRepairBlueprintCard report={report} />

          {/* AI Material & Bill of Quantities (BoQ) Estimate */}
          {report.boq_estimate && (
            <section className="vg-panel space-y-3.5 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 pb-3">
                <div className="flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-[#ff4f00]" />
                  <h2 className="text-base font-bold text-slate-900">
                    AI Material &amp; Bill of Quantities (BoQ)
                  </h2>
                </div>
                <span className="font-mono text-sm font-bold text-[#ff4f00]">
                  ₹{report.boq_estimate.total_estimate_inr.toLocaleString('en-IN')} Est.
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                <div className="vg-cell p-2.5">
                  <span className="text-[11px] text-slate-500">Scope / Dimensions</span>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {report.boq_estimate.estimated_dimensions}
                  </p>
                </div>
                <div className="vg-cell p-2.5">
                  <span className="text-[11px] text-slate-500">Crew &amp; Labor</span>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {report.boq_estimate.crew_size} Workers · {report.boq_estimate.labor_hours} hrs (₹
                    {report.boq_estimate.labor_cost_inr.toLocaleString('en-IN')})
                  </p>
                </div>
                <div className="vg-cell p-2.5">
                  <span className="text-[11px] text-slate-500">Plant &amp; Equipment</span>
                  <p className="mt-0.5 font-semibold text-slate-900">{report.boq_estimate.equipment}</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-900/10 text-[11px] text-slate-500">
                    <tr>
                      <th className="pb-2">Schedule of Rates Item</th>
                      <th className="pb-2 text-right">Qty</th>
                      <th className="pb-2 text-right">Rate</th>
                      <th className="pb-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/8">
                    {report.boq_estimate.materials.map((m) => (
                      <tr key={m.item}>
                        <td className="py-2 text-slate-800">{m.item}</td>
                        <td className="py-2 text-right font-mono text-slate-600">
                          {m.quantity} {m.unit}
                        </td>
                        <td className="py-2 text-right font-mono text-slate-500">
                          ₹{m.unit_rate_inr.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold text-slate-900">
                          ₹{m.amount_inr.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="font-mono text-[10px] text-slate-500">
                Ref: {report.boq_estimate.schedule_of_rates_ref}
              </p>
            </section>
          )}

          <section className="vg-panel p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">Location</h2>
              <span className="font-mono text-xs font-semibold text-[#0b2b26]">
                {report.lat.toFixed(5)}, {report.lng.toFixed(5)}
              </span>
            </div>
            <p className="mb-3.5 text-xs text-slate-500">{report.address}</p>
            <CivicMap
              reports={[report]}
              center={[report.lat, report.lng]}
              zoom={15}
              showHotspots={false}
              heightClass="h-64"
            />
          </section>
        </div>

        <aside className="space-y-6 lg:col-span-5">
          <section className="spruce-deck p-6">
            <div className="flex items-baseline justify-between border-b border-white/14 pb-3">
              <h2 className="text-base font-bold text-white">AI triage</h2>
              <span className="font-mono text-sm font-bold text-[#22d3ee]">{report.urgency_score}/100</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-emerald-50/85">
              {report.ai_analysis?.summary ||
                `Classified as ${report.category} and routed to ${report.department}.`}
            </p>
            {report.ai_analysis?.reasoning && report.ai_analysis.reasoning.length > 0 && (
              <ul className="mt-3.5 space-y-2 border-t border-white/12 pt-3.5 text-xs text-emerald-100/75">
                {report.ai_analysis.reasoning.map((r, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#22d3ee]" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {report.photo_forensics && (
            <section className="vg-panel space-y-2.5 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Photo Authenticity &amp; Forensics
                  </h2>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-800">
                  {report.photo_forensics.authenticity_score}/100 Trust
                </span>
              </div>
              <p className="text-xs text-slate-600">{report.photo_forensics.verdict}</p>
              <div className="flex flex-wrap gap-1.5 font-mono text-[10px] text-slate-600">
                <span className="rounded-md border border-slate-900/10 bg-slate-100 px-2 py-0.5">
                  Entropy: {report.photo_forensics.shannon_entropy} bits/B
                </span>
                <span className="rounded-md border border-slate-900/10 bg-slate-100 px-2 py-0.5">
                  Channel: {report.photo_forensics.capture_channel.replace('_', ' ')}
                </span>
                <span className="rounded-md border border-slate-900/10 bg-slate-100 px-2 py-0.5">
                  EXIF: {report.photo_forensics.exif_present ? 'Verified' : 'Stripped'}
                </span>
              </div>
            </section>
          )}

          {report.citizen_verified !== null && report.citizen_feedback && (
            <section className="vg-panel border-emerald-500/35 bg-emerald-50 p-5">
              <h2 className="text-sm font-bold text-emerald-900">Citizen verification</h2>
              <p className="mt-1.5 text-sm font-medium text-emerald-950">&ldquo;{report.citizen_feedback}&rdquo;</p>
            </section>
          )}

          <section className="vg-panel p-6">
            <div className="flex items-center justify-between border-b border-slate-900/10 pb-3">
              <h2 className="text-base font-bold text-slate-900">SHA-256 Audit trail</h2>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                Hash-Chained
              </span>
            </div>
            <ol className="mt-4 space-y-4 border-l border-slate-900/15 pl-4">
              {events.map((ev) => (
                <li key={ev.id} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[20px] top-1.5 h-2 w-2 rounded-full bg-[#ff4f00]"
                  />
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{ev.actor_name}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {formatRelativeTime(ev.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{ev.message}</p>
                  {ev.event_hash && (
                    <p className="mt-1 font-mono text-[10px] text-[#0b2b26]">
                      sha256:{ev.event_hash.slice(0, 16)}…
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
