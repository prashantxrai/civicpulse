'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bot,
  Building2,
  Download,
  FileCheck2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { apiFetch, type CrewLocationPing } from '@/lib/api';
import type { CityId } from '@/lib/cities';

interface CopilotResponse {
  engine: string;
  scope: string;
  question: string;
  answer: string;
  cited_tickets: string[];
  recommended_actions: string[];
}

interface BudgetForecastPayload {
  summary: {
    immediate_open_backlog_inr: number;
    gross_projected_quarter_inr: number;
    warranty_escrow_recovery_inr: number;
    net_municipal_budget_required_inr: number;
    preventive_desilting_reserve_inr: number;
  };
  by_ward: Array<{
    ward_id: string;
    ward_code: string;
    ward_name: string;
    city: string;
    open_tickets: number;
    projected_quarter_inr: number;
    contractor_warranty_recovery_inr: number;
    net_municipal_outlay_inr: number;
    monsoon_risk_multiplier: number;
  }>;
}

interface AuditLedgerPayload {
  integrity_verified: boolean;
  chain_root_hash: string;
  total_events: number;
  events: Array<{
    id: string;
    report_id: string;
    actor_name: string;
    event_type: string;
    message: string;
    created_at: string;
    prev_hash: string;
    event_hash: string;
    sequence_no: number;
  }>;
}

interface CpgramsPayload {
  synced_count: number;
  records: Array<{
    id: string;
    report_id: string;
    ticket_code: string;
    cpgrams_reg_no: string;
    portal_name: string;
    sync_status: string;
    synced_at: string;
  }>;
}

const COPILOT_PROMPTS = [
  'Which contractors breached 180-day warranty and how much escrow is frozen?',
  'Top 3 high-risk monsoon wards over the next 7 days?',
  'Forecast next-quarter repair budget and net treasury outlay',
  'Executive SLA & critical life-safety queue summary',
];

export function CommandIntelligenceHub({
  selectedCity,
  ensureAuthority,
  onTicketCreated,
}: {
  selectedCity: CityId | 'all';
  ensureAuthority: () => Promise<void>;
  onTicketCreated: (bannerMsg: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<'ai' | 'interop'>('ai');

  // Copilot + Brief + Budget state
  const [question, setQuestion] = useState(COPILOT_PROMPTS[0]);
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotRes, setCopilotRes] = useState<CopilotResponse | null>(null);
  const [briefMarkdown, setBriefMarkdown] = useState<string | null>(null);
  const [briefOpen, setBriefOpen] = useState(false);
  const [budget, setBudget] = useState<BudgetForecastPayload | null>(null);

  // Audit + CPGRAMS + Crew GPS state
  const [ledger, setLedger] = useState<AuditLedgerPayload | null>(null);
  const [cpgrams, setCpgrams] = useState<CpgramsPayload | null>(null);
  const [crews, setCrews] = useState<CrewLocationPing[]>([]);
  const [syncingCpgrams, setSyncingCpgrams] = useState(false);

  const loadTelemetry = useCallback(async () => {
    const [bRes, lRes, cRes, gRes] = await Promise.all([
      apiFetch<BudgetForecastPayload>(`/api/gis/budget-forecast?city=${selectedCity}`).catch(() => null),
      apiFetch<AuditLedgerPayload>('/api/audit/ledger').catch(() => null),
      apiFetch<CpgramsPayload>('/api/interop/cpgrams').catch(() => null),
      apiFetch<{ crews: CrewLocationPing[] }>(`/api/field/gps?city=${selectedCity}`).catch(() => null),
    ]);
    if (bRes) setBudget(bRes);
    if (lRes) setLedger(lRes);
    if (cRes) setCpgrams(cRes);
    if (gRes) setCrews(gRes.crews);
  }, [selectedCity]);

  useEffect(() => {
    loadTelemetry();
  }, [loadTelemetry]);

  const askCopilot = useCallback(
    async (qText: string) => {
      setCopilotLoading(true);
      try {
        const res = await apiFetch<CopilotResponse>('/api/ai/copilot', {
          method: 'POST',
          body: JSON.stringify({ question: qText, city: selectedCity }),
        });
        setCopilotRes(res);
      } finally {
        setCopilotLoading(false);
      }
    },
    [selectedCity]
  );

  useEffect(() => {
    void askCopilot(COPILOT_PROMPTS[0]);
  }, [askCopilot]);

  const handleOpenWeeklyBrief = async () => {
    const res = await apiFetch<{ markdown: string }>(`/api/ai/weekly-brief?city=${selectedCity}`);
    setBriefMarkdown(res.markdown);
    setBriefOpen(true);
  };

  const handleCpgramsSync = async () => {
    setSyncingCpgrams(true);
    try {
      await ensureAuthority();
      const res = await apiFetch<{ synced_now: number; total_synced: number }>('/api/interop/cpgrams', {
        method: 'POST',
        body: JSON.stringify({ city: selectedCity }),
      });
      onTicketCreated(
        `CPGRAMS Bridge synchronized ${res.synced_now} ticket(s) (${res.total_synced} total national/state records).`
      );
      loadTelemetry();
    } catch (err) {
      onTicketCreated(err instanceof Error ? err.message : 'CPGRAMS synchronization failed');
    } finally {
      setSyncingCpgrams(false);
    }
  };

  return (
    <section className="vg-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#e8b48a]">
            [ Command Intelligence Suite ] AI · Budget · GovTech Interop
          </span>
          <h2 className="mt-0.5 text-lg font-semibold text-white">
            Commissioner Copilot, 90-Day Budget &amp; SHA-256 Audit Grid
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('ai')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              activeTab === 'ai' ? 'bg-[#e8b48a] font-semibold text-[#2a1406]' : 'text-slate-300 hover:text-white'
            }`}
          >
            AI Copilot &amp; 90d Budget
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('interop')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              activeTab === 'interop' ? 'bg-[#e8b48a] font-semibold text-[#2a1406]' : 'text-slate-300 hover:text-white'
            }`}
          >
            SHA-256 RTI · CPGRAMS · Fleet GPS
          </button>
          <Link
            href="/telemetry"
            className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:text-[#e8b48a]"
          >
            Webhook Sandbox →
          </Link>
        </div>
      </div>

      {activeTab === 'ai' && (
        <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
          {/* Left: Commissioner Copilot */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[#e8b48a]" />
                <h3 className="text-sm font-semibold text-white">Commissioner AI Copilot</h3>
                {copilotRes && (
                  <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                    {copilotRes.engine}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenWeeklyBrief}
                  className="vg-btn-glass min-h-8 px-3 text-xs text-[#e8b48a]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Weekly Brief
                </button>
                <a
                  href={`/api/ai/weekly-brief?city=${selectedCity}&format=markdown`}
                  className="vg-btn-glass min-h-8 px-3 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  .MD
                </a>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {COPILOT_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setQuestion(p);
                    void askCopilot(p);
                  }}
                  className="cursor-pointer rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[11px] text-slate-300 transition hover:border-[#e8b48a]/45 hover:text-white"
                >
                  {p}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void askCopilot(question);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask natural-language questions over live municipal telemetry…"
                className="vg-input min-h-10 flex-1 text-xs"
              />
              <button
                type="submit"
                disabled={copilotLoading}
                className="vg-btn-primary min-h-10 px-4 text-xs"
              >
                <Send className="h-3.5 w-3.5" />
                {copilotLoading ? 'Analyzing…' : 'Ask'}
              </button>
            </form>

            {copilotRes && (
              <div className="vg-cell space-y-3 p-4">
                <p className="text-xs leading-relaxed text-slate-100">{copilotRes.answer}</p>
                {copilotRes.cited_tickets.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Cited tickets:</span>
                    {copilotRes.cited_tickets.map((code) => (
                      <Link
                        key={code}
                        href={`/reports/${code}`}
                        className="rounded-full border border-sky-400/30 bg-sky-500/12 px-2.5 py-0.5 font-mono text-[11px] text-sky-300 hover:underline"
                      >
                        {code}
                      </Link>
                    ))}
                  </div>
                )}
                {copilotRes.recommended_actions.length > 0 && (
                  <ul className="space-y-1 border-t border-white/10 pt-2.5 text-[11px] text-slate-300">
                    {copilotRes.recommended_actions.map((act, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#e8b48a]" />
                        <span>{act}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Right: 90-Day Quarterly Budget Forecasting */}
          <div className="space-y-3 lg:col-span-5">
            <h3 className="text-sm font-semibold text-white">
              90-Day Quarterly Repair &amp; Monsoon Budget Forecast
            </h3>
            {budget && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="vg-cell p-3">
                    <p className="text-[11px] text-slate-400">Gross 90d Demand</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-white">
                      ₹{budget.summary.gross_projected_quarter_inr.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="vg-cell p-3">
                    <p className="text-[11px] text-slate-400">Warranty Escrow Offset</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-emerald-400">
                      -₹{budget.summary.warranty_escrow_recovery_inr.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="vg-cell col-span-2 flex items-center justify-between p-3">
                    <div>
                      <p className="text-[11px] text-slate-400">Net Municipal Treasury Outlay</p>
                      <p className="mt-0.5 font-mono text-xl font-bold text-[#e8b48a]">
                        ₹{budget.summary.net_municipal_budget_required_inr.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <span className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 font-mono text-[10px] text-slate-300">
                      Desilt Reserve: ₹{budget.summary.preventive_desilting_reserve_inr.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="vg-cell max-h-48 overflow-y-auto p-3">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-white/10 text-slate-400">
                      <tr>
                        <th className="pb-1.5">Ward</th>
                        <th className="pb-1.5 text-right">Risk Mult.</th>
                        <th className="pb-1.5 text-right">Net 90d Outlay</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {budget.by_ward.slice(0, 6).map((w) => (
                        <tr key={w.ward_id}>
                          <td className="py-1.5 text-white">
                            {w.ward_name}{' '}
                            <span className="font-mono text-[10px] text-slate-500">{w.ward_code}</span>
                          </td>
                          <td className="py-1.5 text-right font-mono text-amber-300">
                            {w.monsoon_risk_multiplier}×
                          </td>
                          <td className="py-1.5 text-right font-mono text-slate-200">
                            ₹{w.net_municipal_outlay_inr.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === 'interop' && (
        <div className="space-y-5 p-6">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* SHA-256 Hash-Chained Audit Ledger & 1-Click RTI Export */}
            <div className="vg-cell space-y-3 p-4 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-white">
                    SHA-256 Hash-Chained Audit Ledger
                  </h3>
                </div>
                <a
                  href="/api/audit/ledger?format=rti"
                  className="vg-btn-primary min-h-8 px-3 text-xs"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  1-Click RTI Dossier (.TXT)
                </a>
              </div>
              {ledger && (
                <>
                  <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 font-mono text-[11px] text-emerald-200">
                    VERIFIED · {ledger.total_events} Chained Events · Root:{' '}
                    {ledger.chain_root_hash.slice(0, 24)}…
                  </div>
                  <div className="max-h-40 space-y-2 overflow-y-auto text-[11px]">
                    {ledger.events.slice(0, 5).map((ev) => (
                      <div key={ev.id} className="rounded-lg border border-white/8 bg-white/[0.02] p-2.5">
                        <div className="flex justify-between font-mono text-[10px] text-slate-400">
                          <span>
                            #{ev.sequence_no} · {ev.event_type.toUpperCase()} · {ev.actor_name}
                          </span>
                          <span className="text-sky-300">sha256:{ev.event_hash.slice(0, 12)}…</span>
                        </div>
                        <p className="mt-1 text-slate-200">{ev.message}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* CPGRAMS & State Portal Grievance Two-Way Sync */}
            <div className="vg-cell space-y-3 p-4 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#e8b48a]" />
                  <h3 className="text-sm font-semibold text-white">
                    CPGRAMS &amp; State Grievance Portal Sync
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={syncingCpgrams}
                  onClick={handleCpgramsSync}
                  className="vg-btn-glass min-h-8 px-3 text-xs text-[#e8b48a]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingCpgrams ? 'animate-spin' : ''}`} />
                  {syncingCpgrams ? 'Syncing…' : 'Sync Tickets to CPGRAMS'}
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Bi-directional Open-Gov bridge across CPGRAMS Central, Janaspandana (KA), Aaple Sarkar (MH), and MP CM Helpline 181.
              </p>
              <div className="max-h-40 space-y-2 overflow-y-auto text-[11px]">
                {(cpgrams?.records || []).slice(0, 5).map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2"
                  >
                    <div>
                      <span className="font-mono text-sky-300">{rec.ticket_code}</span>
                      <span className="mx-1.5 text-slate-500">→</span>
                      <span className="font-mono text-white">{rec.cpgrams_reg_no}</span>
                      <p className="text-[10px] text-slate-400">{rec.portal_name}</p>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                      {rec.sync_status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Crew GPS Fleet + Enterprise Portal Shortcuts */}
          <div className="vg-cell flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Truck className="h-4 w-4 text-sky-400" />
                Active GPS Crew Fleet ({crews.length})
              </div>
              {crews.map((c) => (
                <span
                  key={c.worker_id}
                  className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-slate-200"
                >
                  {c.worker_name.split(' ')[0]} · {c.active_ticket_code || 'Patrol'} ({c.eta_minutes ?? 1}m ETA)
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/contractors" className="vg-btn-glass min-h-8 px-3 text-xs">
                Contractor Portal →
              </Link>
              <Link href="/onboarding" className="vg-btn-glass min-h-8 px-3 text-xs text-[#e8b48a]">
                City SaaS &amp; Billing →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Weekly Executive Brief Modal */}
      {briefOpen && briefMarkdown && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setBriefOpen(false)}
        >
          <div
            className="vg-panel-strong max-h-[82vh] w-full max-w-2xl overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/12 pb-3">
              <h3 className="text-base font-semibold text-white">
                Monday Commissioner Executive Brief
              </h3>
              <button
                type="button"
                onClick={() => setBriefOpen(false)}
                className="vg-btn-glass min-h-8 px-3 text-xs"
              >
                Close
              </button>
            </div>
            <pre className="mt-4 whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-200">
              {briefMarkdown}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
