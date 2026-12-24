'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Cpu } from 'lucide-react';
import { LiveBackendWorkbench } from '@/components/LiveBackendWorkbench';
import { WebhookSandboxPanel } from '@/components/WebhookSandboxPanel';

export default function SystemTelemetryPage() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-4 pt-24 pb-28 sm:px-6 md:pb-12">
      <div className="vg-panel p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#0b2b26]/20 bg-[#0b2b26] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-[#22d3ee]">
              <Cpu className="h-3.5 w-3.5" />
              System Diagnostics &amp; Integration Sandbox
            </div>
            <h1 className="font-display text-3xl font-bold text-slate-950">
              Live Infrastructure Telemetry &amp; Webhook Console
            </h1>
            <p className="max-w-2xl text-sm text-slate-600">
              Real-time PostgreSQL health checks, API probe runner, SHA-256 ledger status, and interactive
              simulators for Satellite CV, IoT drains, 2G SMS, Social Geo-NER, and WhatsApp Cloud intake.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link href="/" className="vg-btn-glass text-xs">
              <ArrowLeft className="h-3.5 w-3.5" />
              Live City Map
            </Link>
            <Link href="/dashboard" className="vg-btn-primary text-xs">
              Authority Dispatch →
            </Link>
          </div>
        </div>
      </div>

      <LiveBackendWorkbench />

      <WebhookSandboxPanel />
    </div>
  );
}
