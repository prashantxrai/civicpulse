'use client';

import React, { useState } from 'react';
import { Mic, MicOff, ScanLine } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface VoiceBatchToolsProps {
  onTranscript: (text: string) => void;
  lat: number;
  lng: number;
}

const LANGS = [
  { code: 'en-IN', label: 'EN' },
  { code: 'hi-IN', label: 'HI' },
  { code: 'kn-IN', label: 'KN' },
  { code: 'mr-IN', label: 'MR' },
];

export function VoiceBatchTools({ onTranscript, lat, lng }: VoiceBatchToolsProps) {
  const [lang, setLang] = useState('en-IN');
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [batchResults, setBatchResults] = useState<Array<{ name: string; label: string; urgency: number }>>([]);
  const [scanningBatch, setScanningBatch] = useState(false);

  const toggleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setStatus('Voice capture not supported in this browser — try Chrome/Edge.');
      return;
    }
    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = false;
    setListening(true);
    setStatus(`Listening in ${LANGS.find((l) => l.code === lang)?.label || lang}…`);
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript?.trim();
      if (text) {
        onTranscript(text);
        setStatus(`Captured: "${text}"`);
      }
    };
    rec.onerror = () => {
      setStatus('Could not capture audio. Check microphone permission.');
      setListening(false);
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleBatchScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    if (files.length === 0) return;
    setScanningBatch(true);
    setBatchResults([]);
    const out: Array<{ name: string; label: string; urgency: number }> = [];
    for (const file of files) {
      try {
        const fd = new FormData();
        fd.append('image', file);
        fd.append('title', `Corridor scan frame ${file.name}`);
        fd.append('lat', String(lat));
        fd.append('lng', String(lng));
        const res = await apiFetch<{ analysis: { category_label?: string; urgency_score?: number } }>(
          '/api/reports/analyze',
          { method: 'POST', body: fd }
        );
        out.push({
          name: file.name,
          label: res.analysis.category_label || 'Hazard',
          urgency: res.analysis.urgency_score ?? 75,
        });
      } catch {
        out.push({ name: file.name, label: 'Skipped (invalid/limit)', urgency: 0 });
      }
    }
    setBatchResults(out);
    setScanningBatch(false);
    e.target.value = '';
  };

  return (
    <div className="vg-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      {/* Multilingual Voice Intake */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={toggleVoice}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            listening
              ? 'bg-rose-500 text-white animate-pulse'
              : 'border border-[#e8b48a]/40 bg-[#e8b48a]/12 text-[#e8b48a] hover:bg-[#e8b48a]/25'
          }`}
        >
          {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          {listening ? 'Listening…' : 'Voice Intake'}
        </button>
        <div className="flex rounded-full border border-white/12 bg-white/[0.04] p-0.5">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              className={`cursor-pointer rounded-full px-2 py-0.5 font-mono text-[10px] transition ${
                lang === l.code ? 'bg-[#e8b48a] font-bold text-[#2a1406]' : 'text-white/65 hover:text-white'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
        {status && <span className="text-[11px] text-white/65">{status}</span>}
      </div>

      {/* Dashcam / Batch Street Scanner */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/12 px-3.5 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25">
          <ScanLine className="h-3.5 w-3.5" />
          {scanningBatch ? 'Scanning Corridor…' : 'Batch Street Scan (up to 5 photos)'}
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={handleBatchScan}
            className="hidden"
          />
        </label>
        {batchResults.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {batchResults.map((b, i) => (
              <span
                key={`${b.name}-${i}`}
                className="rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-0.5 font-mono text-[10px] text-white/85"
              >
                {b.label} {b.urgency > 0 ? `(${b.urgency})` : ''}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
