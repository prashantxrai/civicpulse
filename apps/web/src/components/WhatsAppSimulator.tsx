'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

interface ChatMessage {
  id: string;
  sender: 'citizen' | 'bot';
  text: string;
  time: string;
  meta?: {
    ticketCode: string;
    city: string;
    ward: string;
    category: string;
    urgency: number;
    warrantyBreach: boolean;
  };
}

interface WebhookReply {
  ok: boolean;
  mode: string;
  ticket_code: string;
  ward: { id: string; name: string; code: string; city: string };
  triage: {
    category: string;
    category_label: string;
    severity: string;
    urgency_score: number;
    department: string;
    recommended_sla_hours: number;
    duplicates_found: number;
    warranty_breach: boolean;
  };
  reply_text: string;
}

const PRESETS = [
  {
    label: 'Manhole · Bengaluru',
    text: 'Uncovered deep manhole outside CMH Metro Gate B, Bengaluru. Two-wheelers at high risk.',
    lat: 12.9781,
    lng: 77.6384,
  },
  {
    label: 'Repeat Pothole · Pune',
    text: 'Same Paud Road patch near Kothrud Vanaz Corner opened up again after rain, Pune.',
    lat: 18.5082,
    lng: 73.8065,
  },
  {
    label: 'Water Burst · Indore',
    text: 'Pressurized Narmada feeder pipe leaking heavily near Vijay Nagar Square, Indore.',
    lat: 22.7521,
    lng: 75.8944,
  },
];

function nowTime(): string {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function WhatsAppSimulator({
  onClose,
  onFillForm,
}: {
  onClose: () => void;
  onFillForm?: (payload: { description: string; lat: number; lng: number }) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Namaste! Send a civic issue photo, description, or live GPS pin in Bengaluru, Pune, or Indore. CivicPulse AI will score urgency & route to your Ward Engineer.',
      time: '',
    },
  ]);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' && !m.time ? { ...m, time: nowTime() } : m))
    );
  }, []);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const sendMessage = async (text: string, lat?: number, lng?: number) => {
    const clean = text.trim();
    if (!clean || sending) return;

    const citizenMsg: ChatMessage = {
      id: `c-${Date.now()}`,
      sender: 'citizen',
      text: clean,
      time: nowTime(),
    };
    setMessages((prev) => [...prev, citizenMsg]);
    setDraft('');
    setSending(true);

    try {
      const payload = {
        entry: [
          {
            changes: [
              {
                value: {
                  messages: [
                    {
                      from: '919845011223',
                      type: 'text',
                      text: { body: clean },
                      ...(lat != null && lng != null
                        ? { location: { latitude: lat, longitude: lng } }
                        : {}),
                    },
                  ],
                },
              },
            ],
          },
        ],
      };

      const res = await apiFetch<WebhookReply>('/api/webhooks/whatsapp', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text: res.reply_text,
          time: nowTime(),
          meta: {
            ticketCode: res.ticket_code,
            city: res.ward.city,
            ward: res.ward.name,
            category: res.triage.category_label,
            urgency: res.triage.urgency_score,
            warrantyBreach: res.triage.warranty_breach,
          },
        },
      ]);

      if (onFillForm && lat != null && lng != null) {
        onFillForm({ description: clean, lat, lng });
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'bot',
          text: err instanceof Error ? err.message : 'Unable to reach WhatsApp triage webhook.',
          time: nowTime(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="oled-screen overflow-hidden border-emerald-400/30">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0b2b26] px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/35">
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth={2}>
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <span>WhatsApp Cloud API Intake Bot</span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                Webhook Console
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Live POST /api/webhooks/whatsapp · Connect Meta Business token to go live city-wide
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="vg-btn-glass min-h-8 px-3 text-xs"
        >
          Close bot
        </button>
      </div>

      <div className="space-y-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-400">Sample payloads:</span>
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              disabled={sending}
              onClick={() => sendMessage(p.text, p.lat, p.lng)}
              className="min-h-7 cursor-pointer rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="max-h-72 space-y-2.5 overflow-y-auto rounded-2xl border border-white/10 bg-black/45 p-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === 'citizen' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.sender === 'citizen'
                    ? 'rounded-br-sm bg-emerald-600/35 text-emerald-50 ring-1 ring-emerald-400/30'
                    : 'rounded-bl-sm bg-white/[0.07] text-slate-200 ring-1 ring-white/10'
                }`}
              >
                <p className="whitespace-pre-line">{m.text}</p>
                {m.meta && (
                  <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/10 pt-2 text-[10px]">
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-white">
                      {m.meta.city} · {m.meta.ward}
                    </span>
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-sky-200">
                      Urgency {m.meta.urgency}/100
                    </span>
                    {m.meta.warrantyBreach && (
                      <span className="rounded bg-rose-500/25 px-1.5 py-0.5 font-semibold text-rose-200">
                        Warranty Hold
                      </span>
                    )}
                  </div>
                )}
                <span className="mt-1 block text-right font-mono text-[10px] text-slate-400">
                  {m.time}
                </span>
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-bl-sm bg-white/[0.06] px-3.5 py-2 text-xs text-slate-400">
                CivicPulse AI routing complaint…
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(draft);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type a WhatsApp complaint (e.g. Open pothole in Kothrud Pune)…"
            className="vg-input flex-1 text-xs"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="vg-btn-primary min-h-9 px-4 text-xs disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
