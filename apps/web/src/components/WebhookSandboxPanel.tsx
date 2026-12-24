'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { MessageCircle, MessageSquareText, Radio, Satellite, ShieldAlert } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { WhatsAppSimulator } from '@/components/WhatsAppSimulator';

export function WebhookSandboxPanel() {
  const { user } = useAuth();
  const [corridorId, setCorridorId] = useState('sat-blr-orr');
  const [sensorId, setSensorId] = useState('IOT-SWD-BLR-09');
  const [socialText, setSocialText] = useState(
    'Massive water pipeline burst flooding ITPL Main Road near Hoodi Circle in Whitefield since morning #BWSSB'
  );
  const [smsText, setSmsText] = useState('MANHOLE INDIRANAGAR CMH METRO');
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [waOpen, setWaOpen] = useState(true);

  const requireAuthorityForCommit = (commit: boolean): boolean => {
    if (!commit) return true;
    if (user?.role === 'authority') return true;
    setResultMsg(
      'Sign in with Authority credentials on /login to commit live system tickets. Preview mode works without login.'
    );
    return false;
  };

  const triggerSatelliteScan = async (commit: boolean) => {
    if (!requireAuthorityForCommit(commit)) return;
    setBusyKey('sat');
    try {
      const res = await apiFetch<{
        mode: string;
        report?: { ticket_code: string; ward_name: string };
        corridor?: { title: string; surface_delta_pct: number };
        matched_ward?: { name: string };
      }>('/api/sensing/imagery-scan', {
        method: 'POST',
        body: JSON.stringify({ corridor_id: corridorId, commit }),
      });
      if (res.mode === 'committed' && res.report) {
        setResultMsg(`Satellite/Dashcam CV opened ${res.report.ticket_code} in ${res.report.ward_name}.`);
      } else {
        setResultMsg(
          `Imagery Preview: ${res.corridor?.title} (${res.corridor?.surface_delta_pct}% surface delta in ${res.matched_ward?.name}).`
        );
      }
    } catch (err) {
      setResultMsg(err instanceof Error ? err.message : 'Imagery scan failed');
    } finally {
      setBusyKey(null);
    }
  };

  const triggerIotIngest = async (commit: boolean) => {
    if (!requireAuthorityForCommit(commit)) return;
    setBusyKey('iot');
    try {
      const res = await apiFetch<{
        mode: string;
        report?: { ticket_code: string; ward_name: string };
        sensor?: { label: string; unit: string };
        reading_value?: number;
      }>('/api/iot/ingest', {
        method: 'POST',
        body: JSON.stringify({ sensor_id: sensorId, commit }),
      });
      if (res.mode === 'committed' && res.report) {
        setResultMsg(`IoT Telemetry Gateway opened ${res.report.ticket_code} in ${res.report.ward_name}.`);
      } else {
        setResultMsg(
          `IoT Preview: ${res.sensor?.label} breached threshold at ${res.reading_value} ${res.sensor?.unit}.`
        );
      }
    } catch (err) {
      setResultMsg(err instanceof Error ? err.message : 'IoT ingest failed');
    } finally {
      setBusyKey(null);
    }
  };

  const triggerSocialParse = async (commit: boolean) => {
    if (!requireAuthorityForCommit(commit)) return;
    setBusyKey('social');
    try {
      const res = await apiFetch<{
        mode: string;
        report?: { ticket_code: string; ward_name: string };
        recommended_action?: string;
      }>('/api/sensing/social', {
        method: 'POST',
        body: JSON.stringify({ post_text: socialText, handle: '@citizen_watch', commit }),
      });
      if (res.report) {
        setResultMsg(
          res.mode === 'corroborated_existing'
            ? `Social post corroborated & boosted existing ticket ${res.report.ticket_code}.`
            : `Social Listener opened ${res.report.ticket_code} in ${res.report.ward_name}.`
        );
      } else {
        setResultMsg(`Social Geo-NER Preview: ${res.recommended_action}`);
      }
    } catch (err) {
      setResultMsg(err instanceof Error ? err.message : 'Social listening intake failed');
    } finally {
      setBusyKey(null);
    }
  };

  const triggerSmsIntake = async (commit: boolean) => {
    if (!requireAuthorityForCommit(commit)) return;
    setBusyKey('sms');
    try {
      const res = await apiFetch<{
        mode: string;
        report?: { ticket_code: string; ward_name: string };
        sms_reply?: string;
        sms_reply_preview?: string;
      }>('/api/webhooks/sms', {
        method: 'POST',
        body: JSON.stringify({ from: '+919845011223', body: smsText, commit }),
      });
      const reply = res.sms_reply || res.sms_reply_preview || 'SMS processed.';
      setResultMsg(
        res.mode === 'committed' && res.report
          ? `2G SMS Intake registered ${res.report.ticket_code} in ${res.report.ward_name}.`
          : `2G SMS Receipt: ${reply}`
      );
    } catch (err) {
      setResultMsg(err instanceof Error ? err.message : 'SMS webhook intake failed');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="spruce-deck space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/14 pb-4">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#22d3ee]">
            [ Proactive Sensing &amp; Webhook Sandbox ]
          </span>
          <h2 className="mt-1 text-xl font-bold text-white">
            Satellite CV, IoT Drain Sensors, 2G SMS &amp; WhatsApp Cloud Simulator
          </h2>
          <p className="mt-1 text-xs text-emerald-100/70">
            Test external ingestion webhooks in dry-run preview mode, or commit real PostgreSQL tickets when signed in as Authority.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.role !== 'authority' && (
            <Link href="/login" className="vg-btn-glass min-h-8 px-3 text-xs text-[#22d3ee]">
              <ShieldAlert className="h-3.5 w-3.5" />
              Authority Login for Commits
            </Link>
          )}
          <button
            type="button"
            onClick={() => setWaOpen((v) => !v)}
            className="vg-btn-glass min-h-8 px-3 text-xs text-emerald-300"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            {waOpen ? 'Hide WhatsApp Bot' : 'Open WhatsApp Bot'}
          </button>
        </div>
      </div>

      {resultMsg && (
        <div className="rounded-2xl border border-[#22d3ee]/40 bg-[#22d3ee]/12 px-4 py-3 text-xs text-white">
          {resultMsg}
        </div>
      )}

      {waOpen && <WhatsAppSimulator onClose={() => setWaOpen(false)} />}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="vg-cell space-y-3 p-4">
          <div className="flex items-center gap-2">
            <Satellite className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-white">
              1. Satellite &amp; Transit-Dashcam Change Detection
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Flags 72-hour optical road fracture &amp; illegal dumping deltas before citizens complain.
          </p>
          <select
            value={corridorId}
            onChange={(e) => setCorridorId(e.target.value)}
            className="vg-select min-h-9 w-full text-xs"
          >
            <option value="sat-blr-orr">Bengaluru ORR Flyover Ramp (42.6% Asphalt Delta)</option>
            <option value="sat-blr-ind">Indiranagar 80ft Storm Shoulder (58.1% Rubble Delta)</option>
            <option value="sat-pnq-paud">Pune Paud Rd Viaduct Pillar 48 (37.9% Crater Delta)</option>
            <option value="sat-idr-ab">Indore AB Rd BRTS Lane (31.4% Median Kerb Delta)</option>
          </select>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyKey === 'sat'}
              onClick={() => triggerSatelliteScan(false)}
              className="vg-btn-glass min-h-8 text-xs"
            >
              Preview Scan
            </button>
            <button
              type="button"
              disabled={busyKey === 'sat'}
              onClick={() => triggerSatelliteScan(true)}
              className="vg-btn-primary min-h-8 text-xs"
            >
              Commit System Ticket
            </button>
          </div>
        </div>

        <div className="vg-cell space-y-3 p-4">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">
              2. LoRaWAN / NB-IoT Drain &amp; Streetlight Webhook
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Auto-dispatches crews when culvert ultrasonic fill &gt;= 82% or feeder current drops to 0A.
          </p>
          <select
            value={sensorId}
            onChange={(e) => setSensorId(e.target.value)}
            className="vg-select min-h-9 w-full text-xs"
          >
            <option value="IOT-SWD-BLR-09">IOT-SWD-BLR-09 · Koramangala Culvert (91.4% Fill)</option>
            <option value="IOT-SLP-BLR-44">IOT-SLP-BLR-44 · HSR 19th Main Feeder (0.0 Amps)</option>
            <option value="IOT-WTR-PNQ-17">IOT-WTR-PNQ-17 · Pune JM Rd Trunk Main (46.8% Drop)</option>
          </select>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyKey === 'iot'}
              onClick={() => triggerIotIngest(false)}
              className="vg-btn-glass min-h-8 text-xs"
            >
              Simulate Ping
            </button>
            <button
              type="button"
              disabled={busyKey === 'iot'}
              onClick={() => triggerIotIngest(true)}
              className="vg-btn-primary min-h-8 text-xs"
            >
              Trigger IoT Ticket
            </button>
          </div>
        </div>

        <div className="vg-cell space-y-3 p-4">
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-white">
              3. Social Listening Geo-NER Extractor
            </h3>
          </div>
          <input
            type="text"
            value={socialText}
            onChange={(e) => setSocialText(e.target.value)}
            className="vg-input min-h-9 text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyKey === 'social'}
              onClick={() => triggerSocialParse(false)}
              className="vg-btn-glass min-h-8 text-xs"
            >
              Parse &amp; Match
            </button>
            <button
              type="button"
              disabled={busyKey === 'social'}
              onClick={() => triggerSocialParse(true)}
              className="vg-btn-primary min-h-8 text-xs"
            >
              Corroborate / Open Ticket
            </button>
          </div>
        </div>

        <div className="vg-cell space-y-3 p-4">
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 text-[#ff6b2b]" />
            <h3 className="text-sm font-semibold text-white">
              4. 2G Basic-Phone SMS Shortcode (56161) &amp; Missed-Call
            </h3>
          </div>
          <input
            type="text"
            value={smsText}
            onChange={(e) => setSmsText(e.target.value)}
            placeholder="POTHOLE INDIRANAGAR 100FT RD"
            className="vg-input min-h-9 font-mono text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyKey === 'sms'}
              onClick={() => triggerSmsIntake(false)}
              className="vg-btn-glass min-h-8 text-xs"
            >
              Preview SMS Reply
            </button>
            <button
              type="button"
              disabled={busyKey === 'sms'}
              onClick={() => triggerSmsIntake(true)}
              className="vg-btn-primary min-h-8 text-xs"
            >
              Register SMS Ticket
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
