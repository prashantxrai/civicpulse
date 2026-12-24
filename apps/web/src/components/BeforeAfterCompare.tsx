'use client';

import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Columns2,
  MoveHorizontal,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { mediaUrl, type VerificationAnalysis } from '@/lib/api';

interface BeforeAfterCompareProps {
  beforeUrl: string | null;
  afterUrl: string | null;
  verification: VerificationAnalysis | null;
}

export function BeforeAfterCompare({
  beforeUrl,
  afterUrl,
  verification,
}: BeforeAfterCompareProps) {
  const [sliderPos, setSliderPos] = useState(50);
  const [sideBySide, setSideBySide] = useState(false);
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const beforeSrc = mediaUrl(beforeUrl);
  const afterSrc = mediaUrl(afterUrl);

  if (!beforeSrc && !afterSrc) return null;

  const updateFromClientX = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
    setSliderPos(Math.round(pct));
  };

  return (
    <section className="vg-panel p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {afterSrc ? 'Before and after repair evidence' : 'Field evidence'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {afterSrc
              ? 'Drag directly across the image or use the scrubber to compare original damage vs repair.'
              : 'Original geo-tagged photo captured at time of report.'}
          </p>
        </div>

        {beforeSrc && afterSrc && (
          <button
            type="button"
            onClick={() => setSideBySide((s) => !s)}
            className="vg-btn-glass min-h-8 px-3 text-xs"
          >
            {sideBySide ? (
              <>
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#ff4f00]" />
                Slider
              </>
            ) : (
              <>
                <Columns2 className="h-3.5 w-3.5 text-[#0b2b26]" />
                Side by side
              </>
            )}
          </button>
        )}
      </div>

      {beforeSrc && afterSrc ? (
        sideBySide ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="relative h-64 overflow-hidden rounded-2xl border border-slate-900/12">
              <span className="spatial-glass absolute top-3 left-3 z-10 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white">
                Before
              </span>
              <img src={beforeSrc} alt="Before civic repair" className="compare-img" />
            </div>
            <div className="relative h-64 overflow-hidden rounded-2xl border border-emerald-500/40">
              <span className="absolute top-3 left-3 z-10 rounded-full border border-emerald-400/50 bg-[#0b2b26]/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 backdrop-blur-md">
                After
              </span>
              <img src={afterSrc} alt="After civic repair" className="compare-img" />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div
              ref={stageRef}
              onPointerDown={(e) => {
                setDragging(true);
                e.currentTarget.setPointerCapture(e.pointerId);
                updateFromClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (dragging) updateFromClientX(e.clientX);
              }}
              onPointerUp={() => setDragging(false)}
              onPointerCancel={() => setDragging(false)}
              className="relative h-80 w-full cursor-ew-resize overflow-hidden rounded-2xl border border-slate-900/14 bg-slate-900 select-none touch-none"
            >
              <img src={afterSrc} alt="After repair evidence" className="compare-img pointer-events-none" />
              <div
                className="pointer-events-none absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
              >
                <img src={beforeSrc} alt="Before repair evidence" className="compare-img" />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_16px_rgba(0,0,0,0.5)]"
                style={{ left: `${sliderPos}%` }}
              >
                <span className="vg-pill absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center border border-slate-900/20 bg-white text-[#ff4f00] shadow-lg">
                  <MoveHorizontal className="h-4 w-4" />
                </span>
              </div>
              <span className="spatial-glass pointer-events-none absolute top-3 left-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white">
                Before
              </span>
              <span className="pointer-events-none absolute top-3 right-3 rounded-full border border-emerald-400/50 bg-[#0b2b26]/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 backdrop-blur-md">
                After
              </span>
            </div>

            <label className="flex items-center gap-3 text-xs font-medium text-slate-600">
              <span>Before</span>
              <input
                type="range"
                min={0}
                max={100}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                aria-label="Before and after comparison slider"
                className="h-1.5 flex-1 cursor-ew-resize accent-[#ff4f00]"
              />
              <span>After</span>
            </label>
          </div>
        )
      ) : (
        <div className="relative h-72 w-full overflow-hidden rounded-2xl border border-slate-900/12">
          <img
            src={beforeSrc || afterSrc || ''}
            alt="Reported civic issue"
            className="compare-img"
          />
        </div>
      )}

      {verification && (
        <div className="vg-cell mt-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {verification.possible_duplicate_upload ? (
                <ShieldAlert className="h-4 w-4 text-rose-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
              <span className="text-sm font-semibold text-slate-900">Visual verifier</span>
              <span className="font-mono text-xs font-bold text-emerald-700">
                {verification.verification_score}/100
              </span>
            </div>
            <span className="font-mono text-xs text-slate-500">
              Delta {verification.visual_change_pct}%
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-700">{verification.verdict}</p>
          {verification.checks?.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-slate-600">
              {verification.checks.map((c, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0b2b26]" />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
