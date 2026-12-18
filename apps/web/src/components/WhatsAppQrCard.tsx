'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, Smartphone } from 'lucide-react';

export function WhatsAppQrCard({ compact = false }: { compact?: boolean }) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [targetUrl, setTargetUrl] = useState<string>('https://civicpulse-virid-six.vercel.app/report?wa=1');

  useEffect(() => {
    const waNumber = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '');
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://civicpulse-virid-six.vercel.app';
    const url = waNumber
      ? `https://wa.me/${waNumber}?text=${encodeURIComponent('Hi CivicPulse! Reporting a civic issue with GPS pin.')}`
      : `${origin}/report?wa=1`;
    setTargetUrl(url);

    QRCode.toDataURL(url, {
      margin: 1,
      width: compact ? 168 : 224,
      color: { dark: '#150b04', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => undefined);
  }, [compact]);

  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.08] p-3">
      <div
        className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 shadow-sm"
        style={{ width: compact ? 84 : 104, height: compact ? 84 : 104 }}
        aria-label="QR code to launch WhatsApp Civic Reporting"
      >
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt="Scan to report via WhatsApp or mobile browser"
            className="h-full w-full object-contain"
          />
        ) : (
          <QrCode className="h-8 w-8 text-slate-800" />
        )}
      </div>

      <div className="min-w-0 space-y-1">
        <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-emerald-300">
          <Smartphone className="h-3 w-3" />
          Scan on Phone
        </span>
        <p className="text-xs font-semibold text-white">Instant WhatsApp / Mobile Intake</p>
        <p className="text-[11px] leading-snug text-white/65">
          Scan QR to open zero-install citizen reporting &amp; auto-dispatch straight from any smartphone.
        </p>
        <a
          href={targetUrl}
          className="inline-block font-mono text-[10px] text-emerald-300 underline-offset-2 hover:underline"
        >
          Open Direct Intake Link →
        </a>
      </div>
    </div>
  );
}
