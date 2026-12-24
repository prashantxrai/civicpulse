'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  Gavel,
  HardHat,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch, CATEGORY_LABELS, STATUS_LABELS } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface ContractorSummary {
  contractor_name: string;
  cities: string[];
  work_orders: number;
  verified_count: number;
  active_warranties: number;
  warranty_breaches: number;
  total_contract_inr: number;
  frozen_escrow_inr: number;
  reliability_score: number;
  bid_eligibility: 'suspended_pending_rectification' | 'probation_watch' | 'eligible_tier_1';
}

interface WorkOrderItem {
  id: string;
  ticket_code: string;
  title: string;
  city: string;
  ward_name: string;
  category: string;
  status: string;
  contractor_name: string;
  repair_cost_inr: number;
  warranty_days: number;
  warranty_days_remaining: number | null;
  warranty_breach: boolean;
  warranty_parent_code: string | null;
  escrow_status: 'frozen_warranty_breach' | 'released_under_warranty' | 'held_pending_verification';
  verification_score: number | null;
}

interface DisputeItem {
  id: string;
  contractor_name: string;
  report_id: string;
  ticket_code: string;
  reason: string;
  evidence_note: string;
  claimed_amount_inr: number;
  status: 'pending_review' | 'upheld_freeze' | 'released';
  resolution_note: string | null;
  created_at: string;
}

export default function ContractorPortalPage() {
  const { user } = useAuth();
  const [contractors, setContractors] = useState<ContractorSummary[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrderItem[]>([]);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [selectedVendor, setSelectedVendor] = useState<string>('all');
  const [selectedTicketId, setSelectedTicketId] = useState<string>('');
  const [reason, setReason] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const loadPortal = useCallback(async () => {
    const query =
      selectedVendor !== 'all' ? `?contractor=${encodeURIComponent(selectedVendor)}` : '';
    const res = await apiFetch<{
      contractors: ContractorSummary[];
      work_orders: WorkOrderItem[];
      disputes: DisputeItem[];
    }>(`/api/contractors/disputes${query}`);
    if (selectedVendor === 'all') {
      setContractors(res.contractors);
    }
    setWorkOrders(res.work_orders);
    setDisputes(res.disputes);
    if (!selectedTicketId && res.work_orders[0]) {
      setSelectedTicketId(res.work_orders[0].id);
    }
    setLoaded(true);
  }, [selectedVendor, selectedTicketId]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const handleFileDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId || reason.trim().length < 8) return;
    if (!user) {
      setBanner('Please sign in at /login before filing a contractor escrow dispute.');
      return;
    }
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await apiFetch<{ dispute: DisputeItem }>('/api/contractors/disputes', {
        method: 'POST',
        body: JSON.stringify({
          action: 'file_dispute',
          report_id: selectedTicketId,
          reason,
          evidence_note: evidenceNote,
        }),
      });
      setReason('');
      setEvidenceNote('');
      setBanner(
        `Dispute ${res.dispute.id} filed for ${res.dispute.ticket_code} (₹${res.dispute.claimed_amount_inr.toLocaleString('en-IN')}) and logged to SHA-256 audit chain.`
      );
      loadPortal();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Unable to submit dispute');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjudicate = async (disputeId: string, decision: 'upheld_freeze' | 'released') => {
    if (user?.role !== 'authority') {
      setBanner('Authority sign-in required at /login to adjudicate contractor escrow disputes.');
      return;
    }
    setBanner(null);
    try {
      await apiFetch('/api/contractors/disputes', {
        method: 'POST',
        body: JSON.stringify({
          action: 'adjudicate',
          dispute_id: disputeId,
          decision,
          resolution_note:
            decision === 'released'
              ? 'Verified third-party utility excavation permit; escrow hold released.'
              : 'Core patch compaction failure confirmed by Vision AI forensics; freeze upheld.',
        }),
      });
      setBanner(`Dispute ${disputeId} adjudicated: ${decision.replace('_', ' ').toUpperCase()}.`);
      loadPortal();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Adjudication failed');
    }
  };

  const totalBook = workOrders.reduce((s, w) => s + w.repair_cost_inr, 0);
  const totalFrozen = workOrders
    .filter((w) => w.warranty_breach)
    .reduce((s, w) => s + w.repair_cost_inr, 0);
  const activeWarranties = workOrders.filter(
    (w) => w.warranty_days_remaining != null && w.warranty_days_remaining > 0
  ).length;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 pt-24 pb-28 sm:px-6 md:pb-12">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-900/10 pb-5 lg:flex-row lg:items-end">
        <div>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#ff4f00]">
            [ Vendor Accountability &amp; Escrow ] 180-Day Defect Liability Portal
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-950 sm:text-4xl">
            Empaneled <span className="text-[#0b2b26]">contractors</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect active municipal work orders, 180-day warranty clocks, escrow holds, reliability scores, and submit dispute evidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by empaneled contractor"
            value={selectedVendor}
            onChange={(e) => setSelectedVendor(e.target.value)}
            className="vg-select min-h-9 text-xs"
          >
            <option value="all">All Empaneled Vendors ({contractors.length})</option>
            {contractors.map((c) => (
              <option key={c.contractor_name} value={c.contractor_name}>
                {c.contractor_name} ({c.reliability_score}/100)
              </option>
            ))}
          </select>
          <Link href="/dashboard" className="vg-btn-glass min-h-9 px-3.5 text-xs">
            Authority Ledger →
          </Link>
        </div>
      </div>

      {banner && (
        <div role="status" className="spruce-deck border-emerald-400/35 px-5 py-3.5 text-xs text-white">
          {banner}
        </div>
      )}

      {/* KPI Strip (#08 Botanical Spruce & OLED) */}
      <section className="spruce-deck grid grid-cols-2 gap-3 p-3.5 sm:p-4 lg:grid-cols-4">
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] text-slate-400 sm:text-xs">Audited work-order book</p>
          <p className="mt-1.5 font-mono text-[18px] font-bold leading-tight tracking-tight text-white sm:text-2xl">
            {loaded ? `₹${totalBook.toLocaleString('en-IN')}` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {loaded ? `${workOrders.length} tracked municipal jobs` : 'Loading ledger…'}
          </p>
        </div>
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] text-slate-400 sm:text-xs">Frozen warranty escrow</p>
          <p className="mt-1.5 font-mono text-[18px] font-bold leading-tight tracking-tight text-[#ff6b2b] sm:text-2xl">
            {loaded ? `₹${totalFrozen.toLocaleString('en-IN')}` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Auto-locked on &lt;= 45m repeat failure</p>
        </div>
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] text-slate-400 sm:text-xs">Active 180-day warranty clocks</p>
          <p className="mt-1.5 font-mono text-[18px] font-bold leading-tight tracking-tight text-emerald-400 sm:text-2xl">
            {loaded ? activeWarranties : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Geo-fenced post-verification lock</p>
        </div>
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] text-slate-400 sm:text-xs">Open escrow disputes</p>
          <p className="mt-1.5 font-mono text-[18px] font-bold leading-tight tracking-tight text-[#22d3ee] sm:text-2xl">
            {loaded ? disputes.filter((d) => d.status === 'pending_review').length : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {loaded ? `${disputes.length} total filings logged` : 'Checking docket…'}
          </p>
        </div>
      </section>

      {/* Vendor Reliability Cards */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        {contractors.slice(0, 8).map((c) => (
          <button
            key={c.contractor_name}
            type="button"
            onClick={() =>
              setSelectedVendor((prev) =>
                prev === c.contractor_name ? 'all' : c.contractor_name
              )
            }
            className={`vg-panel cursor-pointer p-4 text-left transition ${
              selectedVendor === c.contractor_name
                ? 'border-[#ff4f00] bg-orange-50'
                : 'hover:border-slate-900/25'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-bold text-slate-900">{c.contractor_name}</p>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                  c.bid_eligibility === 'suspended_pending_rectification'
                    ? 'bg-rose-100 text-rose-700'
                    : c.bid_eligibility === 'probation_watch'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {c.reliability_score}/100
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {c.cities.join(', ')} · {c.work_orders} orders
            </p>
            <div className="mt-3 flex items-center justify-between border-t border-slate-900/8 pt-2 font-mono text-[11px]">
              <span className="font-semibold text-slate-700">₹{c.total_contract_inr.toLocaleString('en-IN')}</span>
              {c.frozen_escrow_inr > 0 ? (
                <span className="font-bold text-rose-600">
                  ₹{c.frozen_escrow_inr.toLocaleString('en-IN')} Frozen
                </span>
              ) : (
                <span className="font-semibold text-emerald-700">Tier-1 Eligible</span>
              )}
            </div>
          </button>
        ))}
      </section>

      {/* Work Orders & Warranty Clocks */}
      <section className="vg-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 px-4 py-4 sm:px-6">
          <h2 className="text-base font-bold text-slate-900">
            Work orders &amp; 180-day warranty countdowns
          </h2>
          <span className="shrink-0 font-mono text-xs text-slate-500">{workOrders.length} work orders</span>
        </div>

        {/* Mobile Stacked Cards (Zero horizontal table scrolling on 390px) */}
        <div className="divide-y divide-slate-900/10 md:hidden">
          {workOrders.map((wo) => (
            <div key={wo.id} className="space-y-3 p-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/reports/${wo.id}`}
                    className="font-mono font-bold text-[#ff4f00] hover:underline"
                  >
                    {wo.ticket_code}
                  </Link>
                  <p className="mt-0.5 font-semibold text-slate-900">{wo.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {wo.contractor_name} · {wo.city} · {wo.ward_name}
                  </p>
                </div>
                <div className="shrink-0 text-right font-mono">
                  <span className={wo.warranty_breach ? 'font-bold text-rose-600' : 'font-semibold text-slate-900'}>
                    ₹{wo.repair_cost_inr.toLocaleString('en-IN')}
                  </span>
                  <p className="text-[10px] text-slate-500">{wo.escrow_status.replace(/_/g, ' ')}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {wo.warranty_breach ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-rose-700">
                    <ShieldAlert className="h-3 w-3" />
                    BREACHED ({wo.warranty_parent_code || '45m lock'})
                  </span>
                ) : wo.warranty_days_remaining != null ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                    <Clock className="h-3 w-3" />
                    {wo.warranty_days_remaining}d left / {wo.warranty_days}d
                  </span>
                ) : (
                  <span className="text-slate-500">Starts on verification</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTicketId(wo.id);
                    document.getElementById('dispute-form')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="vg-btn-glass min-h-8 px-3 text-[11px]"
                >
                  Contest / Note
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-900/10 bg-slate-50/70 text-slate-500">
              <tr>
                <th className="px-3 py-3 font-semibold lg:px-5">Work Order</th>
                <th className="px-3 py-3 font-semibold lg:px-5">Contractor</th>
                <th className="hidden px-3 py-3 font-semibold xl:table-cell lg:px-5">City / Ward</th>
                <th className="hidden px-3 py-3 font-semibold lg:table-cell lg:px-5">Status</th>
                <th className="px-3 py-3 font-semibold lg:px-5">Warranty Clock</th>
                <th className="px-3 py-3 text-right font-semibold lg:px-5">Escrow / Value</th>
                <th className="px-3 py-3 text-right font-semibold lg:px-5">Dispute</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/8">
              {workOrders.map((wo) => (
                <tr key={wo.id} className="hover:bg-slate-50">
                  <td className="px-3 py-3.5 lg:px-5">
                    <Link
                      href={`/reports/${wo.id}`}
                      className="font-mono font-bold text-[#ff4f00] hover:underline"
                    >
                      {wo.ticket_code}
                    </Link>
                    <p className="mt-0.5 max-w-[180px] truncate font-semibold text-slate-900 lg:max-w-xs">{wo.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {CATEGORY_LABELS[wo.category] || wo.category}
                    </p>
                  </td>
                  <td className="px-3 py-3.5 font-semibold text-slate-800 lg:px-5">{wo.contractor_name}</td>
                  <td className="hidden px-3 py-3.5 text-slate-600 xl:table-cell lg:px-5">
                    {wo.city} · {wo.ward_name}
                  </td>
                  <td className="hidden px-3 py-3.5 text-slate-700 lg:table-cell lg:px-5">
                    {STATUS_LABELS[wo.status] || wo.status}
                  </td>
                  <td className="px-3 py-3.5 lg:px-5">
                    {wo.warranty_breach ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-rose-700">
                        <ShieldAlert className="h-3 w-3" />
                        BREACHED ({wo.warranty_parent_code || '45m lock'})
                      </span>
                    ) : wo.warranty_days_remaining != null ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                        <Clock className="h-3 w-3" />
                        {wo.warranty_days_remaining}d left / {wo.warranty_days}d
                      </span>
                    ) : (
                      <span className="text-slate-500">Starts on verification</span>
                    )}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono lg:px-5">
                    <span className={wo.warranty_breach ? 'font-bold text-rose-600' : 'font-semibold text-slate-900'}>
                      ₹{wo.repair_cost_inr.toLocaleString('en-IN')}
                    </span>
                    <p className="text-[10px] text-slate-500">
                      {wo.escrow_status.replace(/_/g, ' ')}
                    </p>
                  </td>
                  <td className="px-3 py-3.5 text-right lg:px-5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTicketId(wo.id);
                        document.getElementById('dispute-form')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="vg-btn-glass min-h-8 px-3 text-[11px]"
                    >
                      Contest / Note
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Dispute Filing + Adjudication Grid */}
      <section id="dispute-form" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handleFileDispute} className="vg-panel space-y-4 p-6 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-slate-900/10 pb-3">
            <HardHat className="h-4 w-4 text-[#ff4f00]" />
            <h2 className="text-base font-bold text-slate-900">
              Submit warranty / escrow dispute evidence
            </h2>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Work Order Ticket</label>
            <select
              value={selectedTicketId}
              onChange={(e) => setSelectedTicketId(e.target.value)}
              className="vg-select w-full text-xs"
            >
              {workOrders.map((wo) => (
                <option key={wo.id} value={wo.id}>
                  {wo.ticket_code} · {wo.contractor_name} (₹{wo.repair_cost_inr.toLocaleString('en-IN')})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Engineering Dispute Reason</label>
            <input
              type="text"
              required
              minLength={8}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Subsequent telecom/water utility trenching cut across patch…"
              className="vg-input text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Supporting Permit / Site Evidence Reference</label>
            <textarea
              rows={3}
              value={evidenceNote}
              onChange={(e) => setEvidenceNote(e.target.value)}
              placeholder="Attach Road-Cutting Permit ID, batch mix certificate, or timestamped EXIF log…"
              className="vg-textarea py-2 text-xs"
            />
          </div>

          <button type="submit" disabled={submitting} className="vg-btn-primary w-full text-xs">
            <FileWarning className="h-4 w-4" />
            {submitting ? 'Logging to Audit Chain…' : 'Submit Contractor Dispute'}
          </button>
        </form>

        <div className="vg-panel space-y-4 p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-900/10 pb-3">
            <div className="flex items-center gap-2">
              <Gavel className="h-4 w-4 text-[#0b2b26]" />
              <h2 className="text-base font-bold text-slate-900">
                Escrow dispute docket &amp; authority adjudication
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-500">{disputes.length} case(s)</span>
          </div>

          <div className="space-y-3">
            {disputes.map((d) => (
              <div key={d.id} className="vg-cell space-y-2.5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#0b2b26]">{d.id}</span>
                    <span className="mx-1.5 text-slate-500">·</span>
                    <Link
                      href={`/reports/${d.report_id}`}
                      className="font-mono text-xs font-bold text-slate-900 hover:underline"
                    >
                      {d.ticket_code}
                    </Link>
                    <span className="ml-2 text-xs font-bold text-[#ff4f00]">
                      {d.contractor_name}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                      d.status === 'released'
                        ? 'bg-emerald-100 text-emerald-800'
                        : d.status === 'upheld_freeze'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {d.status === 'released' ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : d.status === 'upheld_freeze' ? (
                      <AlertTriangle className="h-3 w-3" />
                    ) : (
                      <ShieldCheck className="h-3 w-3" />
                    )}
                    {d.status.toUpperCase()} · ₹{d.claimed_amount_inr.toLocaleString('en-IN')}
                  </span>
                </div>

                <p className="text-xs font-medium text-slate-800">{d.reason}</p>
                <p className="text-[11px] text-slate-500">Evidence: {d.evidence_note}</p>

                {d.resolution_note && (
                  <p className="rounded-lg border border-slate-900/10 bg-white px-3 py-1.5 text-[11px] font-medium text-[#0b2b26]">
                    Official Ruling: {d.resolution_note}
                  </p>
                )}

                {d.status === 'pending_review' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleAdjudicate(d.id, 'upheld_freeze')}
                      className="vg-btn-glass min-h-8 border-rose-500/35 px-3 text-xs font-semibold text-rose-700"
                    >
                      Uphold Escrow Freeze (Authority)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjudicate(d.id, 'released')}
                      className="vg-btn-glass min-h-8 border-emerald-500/35 px-3 text-xs font-semibold text-emerald-700"
                    >
                      Approve &amp; Release Escrow
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
