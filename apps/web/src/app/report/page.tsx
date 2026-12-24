'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Compass,
  MapPin,
  Send,
  Sparkles,
  ThumbsUp,
  Upload,
} from 'lucide-react';
import { CivicMap } from '@/components/CivicMap';
import { enqueueOfflineReport } from '@/components/PwaManager';
import { VoiceBatchTools } from '@/components/VoiceBatchTools';
import { compressImageFile } from '@/lib/imageCompress';
import { SeverityBadge } from '@/components/StatusBadge';
import { WhatsAppSimulator } from '@/components/WhatsAppSimulator';
import {
  API_BASE,
  apiFetch,
  CATEGORY_LABELS,
  type AiAnalysis,
  type CivicReport,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';

const PRESET_LOCATIONS = [
  {
    label: 'Indiranagar 100ft Rd',
    lat: 12.9787,
    lng: 77.6407,
    address: '100 Feet Road, HAL 2nd Stage, Indiranagar',
  },
  {
    label: 'Koramangala 80ft Rd',
    lat: 12.9355,
    lng: 77.6247,
    address: '80 Feet Road, 4th Block Koramangala',
  },
  {
    label: 'HSR Layout 27th Main',
    lat: 12.912,
    lng: 77.6478,
    address: '27th Main Road, Sector 1, HSR Layout',
  },
  {
    label: 'Whitefield ITPL',
    lat: 12.9702,
    lng: 77.7503,
    address: 'ITPL Main Road, Hope Farm Junction, Whitefield, Bengaluru',
  },
  {
    label: 'Kothrud · Pune',
    lat: 18.5082,
    lng: 73.8065,
    address: 'Paud Road near Vanaz Corner, Kothrud, Pune',
  },
  {
    label: 'Vijay Nagar · Indore',
    lat: 22.7521,
    lng: 75.8944,
    address: 'AB Road near Vijay Nagar Square, Indore',
  },
];

const SAMPLE_SCENARIOS = [
  {
    label: 'Pothole Crater',
    seedUrl: '/uploads/seed/pothole_before.png',
    title: 'Deep crater pothole outside Indiranagar bus bay',
    description: 'Water-filled asphalt crater causing two-wheelers to skid near school crossing.',
    lat: 12.9787,
    lng: 77.6408,
    address: '100 Feet Road, HAL 2nd Stage, Indiranagar',
  },
  {
    label: 'Overflowing Garbage',
    seedUrl: '/uploads/seed/garbage_before.png',
    title: 'Uncollected garbage dump overflowing onto main road',
    description:
      'Plastic waste and wet garbage pile spilling across footpath for 3 days with strong odor.',
    lat: 12.9355,
    lng: 77.6246,
    address: '80 Feet Road, 4th Block Koramangala',
  },
  {
    label: 'Open Manhole',
    seedUrl: '/uploads/seed/manhole_before.png',
    title: 'Uncovered sewer manhole near pedestrian crosswalk',
    description:
      'Broken manhole lid leaving an open pit on the footpath, urgent safety emergency.',
    lat: 12.9756,
    lng: 77.6065,
    address: 'Church Street, Shanthala Nagar, MG Road',
  },
];

export default function ReportIssuePage() {
  const router = useRouter();
  const { user, loginDemo } = useAuth();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('auto');
  const [address, setAddress] = useState('100 Feet Road, HAL 2nd Stage, Indiranagar');
  const [coords, setCoords] = useState({ lat: 12.9787, lng: 77.6407 });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);
  const [matchedWard, setMatchedWard] = useState<{
    code: string;
    name: string;
    zone: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mergedSuccess, setMergedSuccess] = useState<string | null>(null);
  const [showWhatsAppBot, setShowWhatsAppBot] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('wa') === '1') {
      setShowWhatsAppBot(true);
    }
  }, []);

  const runAiAnalysis = useCallback(
    async (file: File | null, t: string, d: string, c: { lat: number; lng: number }) => {
      if (!file && !t.trim() && !d.trim()) return;
      setAnalyzing(true);
      setError(null);
      try {
        const form = new FormData();
        if (file) form.append('image', file);
        form.append('title', t);
        form.append('description', d);
        form.append('lat', String(c.lat));
        form.append('lng', String(c.lng));
        if (category !== 'auto') form.append('category', category);

        const res = await apiFetch<{
          analysis: AiAnalysis;
          ward: { code: string; name: string; zone: string } | null;
        }>('/api/reports/analyze', {
          method: 'POST',
          body: form,
        });
        setAnalysis(res.analysis);
        setMatchedWard(res.ward);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'AI analysis failed');
      } finally {
        setAnalyzing(false);
      }
    },
    [category]
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    const file = await compressImageFile(rawFile);
    setImageFile(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    runAiAnalysis(file, title, description, coords);
  };

  const loadSampleScenario = async (sample: (typeof SAMPLE_SCENARIOS)[number]) => {
    setTitle(sample.title);
    setDescription(sample.description);
    setCoords({ lat: sample.lat, lng: sample.lng });
    setAddress(sample.address);
    setCategory('auto');

    try {
      const resp = await fetch(`${API_BASE}${sample.seedUrl}`);
      const blob = await resp.blob();
      const file = new File([blob], `${sample.label.toLowerCase().replace(/\s+/g, '_')}.png`, {
        type: 'image/png',
      });
      setImageFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      await runAiAnalysis(file, sample.title, sample.description, {
        lat: sample.lat,
        lng: sample.lng,
      });
    } catch {
      await runAiAnalysis(null, sample.title, sample.description, {
        lat: sample.lat,
        lng: sample.lng,
      });
    }
  };

  const useBrowserGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setCoords(next);
        setAddress(`GPS (${next.lat}, ${next.lng})`);
        runAiAnalysis(imageFile, title, description, next);
      },
      () => {
        setError('Could not access GPS permission. Click on the map to set your pin.');
      }
    );
  };

  const handleUpvoteDuplicate = async (reportId: string, ticketCode: string) => {
    try {
      if (!user) await loginDemo('citizen');
      await apiFetch(`/api/reports/${reportId}/upvote`, { method: 'POST' });
      setMergedSuccess(`Confirmed existing ticket ${ticketCode} (+5 civic score).`);
      setTimeout(() => router.push(`/reports/${reportId}`), 1100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm duplicate');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() && !description.trim()) {
      setError('Describe the issue or load a sample scenario first.');
      return;
    }

    setSubmitting(true);
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await enqueueOfflineReport({
          title: title.trim() || 'Offline civic report',
          description: description.trim(),
          category: category === 'auto' ? 'pothole' : category,
          severity: 'high',
          lat: coords.lat,
          lng: coords.lng,
          address: address.trim() || 'Bengaluru GPS Pin',
          imageBlob: imageFile,
          imageName: imageFile?.name || 'capture.jpg',
        });
        setError(
          'Offline detected — saved photo & GPS report to your device queue for auto-sync when back online.'
        );
        setSubmitting(false);
        return;
      }

      if (!user) await loginDemo('citizen');
      const form = new FormData();
      if (imageFile) {
        form.append('image', imageFile);
        form.append('capture_mode', 'camera');
      }
      form.append('title', title.trim());
      form.append('description', description.trim());
      form.append('address', address.trim());
      form.append('lat', String(coords.lat));
      form.append('lng', String(coords.lng));
      if (category !== 'auto') form.append('category', category);

      const res = await apiFetch<{ report: CivicReport }>('/api/reports', {
        method: 'POST',
        body: form,
      });
      router.push(`/reports/${res.report.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  return (
    <div className="mx-auto max-w-[1320px] space-y-6 px-4 pt-24 pb-24 sm:px-6 md:pb-12">
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 lg:flex-row lg:items-end">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#64d2ff]">
            [ 01 ] Vision Triage Intake
          </span>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-white sm:text-4xl">
            Report an <em className="font-serif-accent">issue</em>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Attach a photo and drop a pin. Vision triage scores urgency and checks nearby
            duplicates before filing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 whitespace-nowrap">Sample:</span>
          {SAMPLE_SCENARIOS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => loadSampleScenario(s)}
              className="vg-btn-glass min-h-8 px-3 text-xs"
            >
              {s.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowWhatsAppBot((v) => !v)}
            className={`vg-btn-glass min-h-8 px-3 text-xs ${
              showWhatsAppBot
                ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                : 'text-emerald-300'
            }`}
          >
            WhatsApp Bot
          </button>
        </div>
      </div>

      {showWhatsAppBot && (
        <WhatsAppSimulator
          onClose={() => setShowWhatsAppBot(false)}
          onFillForm={({ description: d, lat, lng }) => {
            setDescription(d);
            setCoords({ lat, lng });
          }}
        />
      )}

      <VoiceBatchTools
        lat={coords.lat}
        lng={coords.lng}
        onTranscript={(spoken) => {
          setDescription((prev) => (prev ? `${prev} ${spoken}` : spoken));
          if (!title.trim()) setTitle(spoken.slice(0, 72));
        }}
      />

      {mergedSuccess && (
        <div
          role="status"
          className="vg-panel-strong flex items-center gap-2.5 border-emerald-400/35 px-5 py-3.5 text-sm text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {mergedSuccess}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="vg-panel-strong flex items-center gap-2.5 border-rose-400/35 px-5 py-3.5 text-sm text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 text-rose-400" />
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Intake Steps */}
        <div className="space-y-5 lg:col-span-7">
          <section className="vg-panel p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-white">1. Evidence photo</h2>
            <label className="mt-3.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.03] p-6 text-center transition hover:border-sky-400/50 hover:bg-white/[0.06]">
              {previewUrl ? (
                <div className="w-full space-y-3">
                  <img
                    src={previewUrl}
                    alt="Uploaded civic issue preview"
                    className="mx-auto max-h-60 rounded-xl border border-white/14 object-cover"
                  />
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300">
                    <Upload className="h-3.5 w-3.5" />
                    Replace photograph
                  </span>
                </div>
              ) : (
                <>
                  <Camera className="h-6 w-6 text-sky-400" />
                  <p className="mt-2.5 text-sm font-medium text-white">
                    Upload or capture a site photo
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    JPG, PNG, or WebP (auto-optimized for mobile uploads)
                  </p>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </section>

          <section className="vg-panel space-y-4 p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">2. Details</h2>
              <button
                type="button"
                onClick={() => runAiAnalysis(imageFile, title, description, coords)}
                disabled={analyzing}
                className="vg-btn-glass min-h-8 px-3 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                {analyzing ? 'Scanning…' : 'Run triage'}
              </button>
            </div>

            <div>
              <label htmlFor="report-title" className="block text-xs font-medium text-slate-300">
                Summary
              </label>
              <input
                id="report-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Deep pothole outside Indiranagar metro entrance"
                className="vg-input mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="report-desc" className="block text-xs font-medium text-slate-300">
                Description
              </label>
              <textarea
                id="report-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Severity, nearby landmarks, and duration…"
                className="vg-textarea mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="report-cat" className="block text-xs font-medium text-slate-300">
                Category (optional override)
              </label>
              <select
                id="report-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="vg-select mt-1.5"
              >
                <option value="auto">Auto-detect with AI</option>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="vg-panel space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">3. Location</h2>
              <button
                type="button"
                onClick={useBrowserGps}
                className="vg-btn-glass min-h-8 px-3 text-xs"
              >
                <Compass className="h-3.5 w-3.5 text-sky-400" />
                Device GPS
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PRESET_LOCATIONS.map((loc) => (
                <button
                  key={loc.label}
                  type="button"
                  onClick={() => {
                    const next = { lat: loc.lat, lng: loc.lng };
                    setCoords(next);
                    setAddress(loc.address);
                    runAiAnalysis(imageFile, title, description, next);
                  }}
                  className="vg-btn-glass min-h-7 px-2.5 text-[11px]"
                >
                  {loc.label}
                </button>
              ))}
            </div>

            <CivicMap
              pickerMode
              pickedCoords={coords}
              onPickCoords={(c) => {
                setCoords(c);
                runAiAnalysis(imageFile, title, description, c);
              }}
              center={[coords.lat, coords.lng]}
              zoom={14}
              heightClass="h-64"
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="report-addr" className="block text-xs font-medium text-slate-300">
                  Address
                </label>
                <input
                  id="report-addr"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="vg-input mt-1"
                />
              </div>
              <div>
                <span className="block text-xs font-medium text-slate-300">Coordinates</span>
                <div className="mt-1 flex h-[42px] items-center rounded-[14px] border border-white/12 bg-white/4 px-3 font-mono text-xs text-sky-300">
                  {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Smoked-Glass Live Triage Readout */}
        <aside className="space-y-5 lg:col-span-5">
          <div className="sticky top-22 space-y-5">
            <section className="vg-panel-strong p-6">
              <div className="flex items-baseline justify-between border-b border-white/10 pb-3.5">
                <h2 className="text-sm font-semibold text-white">AI triage</h2>
                <span className="font-mono text-[11px] text-slate-400">
                  {analyzing ? 'Scanning…' : analysis?.engine || 'Standby'}
                </span>
              </div>

              {!analysis ? (
                <p className="mt-4 text-xs leading-relaxed text-slate-400">
                  Upload a photograph or select a sample above to compute category, urgency index,
                  ward routing, and nearby embedding duplicates.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-400">Classification</p>
                      <p className="mt-0.5 text-base font-semibold text-white">
                        {analysis.category_label || CATEGORY_LABELS[analysis.category || '']}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-sky-400">
                        {Math.round((analysis.confidence || 0.85) * 100)}% confidence
                      </p>
                    </div>
                    <SeverityBadge severity={analysis.severity || 'medium'} />
                  </div>

                  <div className="vg-cell p-4">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-slate-400">Urgency</span>
                      <span className="font-mono text-2xl font-semibold text-white">
                        {analysis.urgency_score}
                        <span className="text-xs text-slate-400">/100</span>
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${
                          (analysis.urgency_score || 0) >= 80
                            ? 'bg-rose-400'
                            : (analysis.urgency_score || 0) >= 65
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                        }`}
                        style={{ width: `${Math.min(100, analysis.urgency_score || 50)}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="vg-cell p-3.5">
                      <p className="text-slate-400">Department</p>
                      <p className="mt-1 font-medium text-white">{analysis.department}</p>
                    </div>
                    <div className="vg-cell p-3.5">
                      <p className="text-slate-400">Target SLA</p>
                      <p className="mt-1 font-mono text-base font-semibold text-sky-300">
                        {analysis.recommended_sla_hours || 24} h
                      </p>
                    </div>
                  </div>

                  {matchedWard && (
                    <div className="flex items-center gap-2 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-100">
                      <MapPin className="h-3.5 w-3.5 text-sky-400" />
                      {matchedWard.name} ({matchedWard.code}, {matchedWard.zone})
                    </div>
                  )}

                  {analysis.reasoning && analysis.reasoning.length > 0 && (
                    <ul className="space-y-1.5 border-t border-white/10 pt-3.5 text-xs text-slate-300">
                      {analysis.reasoning.map((line, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-sky-400" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>

            {/* Duplicate Detection Alert */}
            {analysis?.duplicates && analysis.duplicates.length > 0 && (
              <section className="vg-panel-strong border-amber-400/40 bg-amber-950/35 p-5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div className="flex-1">
                    <h3 className="text-sm font-semibold text-amber-100">
                      Nearby duplicate detected
                    </h3>
                    <p className="mt-1 text-xs text-amber-200/80">
                      64-dim image embeddings matched an open report within 200 m. Confirming it
                      raises priority without splitting crews.
                    </p>
                    <div className="mt-3 space-y-2.5">
                      {analysis.duplicates.slice(0, 2).map((dup) => (
                        <div key={dup.report_id} className="vg-cell p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              href={`/reports/${dup.report_id}`}
                              className="font-mono text-xs text-sky-300 hover:underline"
                            >
                              {dup.ticket_code}
                            </Link>
                            <span className="font-mono text-[11px] text-amber-300">
                              {Math.round(dup.duplicate_score * 100)}% match · {dup.distance_meters}m
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-medium text-white">{dup.title}</p>
                          <button
                            type="button"
                            onClick={() => handleUpvoteDuplicate(dup.report_id, dup.ticket_code)}
                            className="vg-btn-glass mt-2.5 min-h-8 border-amber-400/40 bg-amber-400/15 px-3 text-xs text-amber-100 hover:bg-amber-400/25"
                          >
                            <ThumbsUp className="h-3 w-3" />
                            Confirm & upvote
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="vg-btn-primary min-h-12 w-full"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Submitting…' : 'Submit civic report'}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
