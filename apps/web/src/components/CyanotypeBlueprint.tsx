'use client';

import React from 'react';
import Link from 'next/link';
import { Compass, Layers, ShieldAlert } from 'lucide-react';
import type { CivicReport } from '@/lib/api';

interface BlueprintCategorySpec {
  plateCode: string;
  specTitle: string;
  standardRef: string;
  designDepth: string;
  layers: [string, string, string];
  profile: 'road_cut' | 'manhole_shaft' | 'pipe_culvert' | 'pole_electrical' | 'surface_clearance';
}

const BLUEPRINT_SPECS: Record<string, BlueprintCategorySpec> = {
  pothole: {
    plateCode: 'DWG-RD-01',
    specTitle: 'Bituminous Carriageway Patch Cross-Section',
    standardRef: 'IRC:82-2023 / MORTH Cl. 509',
    designDepth: '-140 mm milled box cut',
    layers: ['40mm BC Wearing Course', '50mm DBM Tack Coat', 'WMM Compacted Subbase'],
    profile: 'road_cut',
  },
  open_manhole: {
    plateCode: 'DWG-MH-04',
    specTitle: 'RCC Inspection Chamber & Cover Ring Assembly',
    standardRef: 'IS 1726:1991 HD-20',
    designDepth: '-4.85 m invert shaft',
    layers: ['SFRC HD-20 Frame Ring', 'Precast Tapered Cone', 'Brick Benching Channel'],
    profile: 'manhole_shaft',
  },
  drainage_blockage: {
    plateCode: 'DWG-SWD-02',
    specTitle: 'Stormwater Box Culvert & Hydraulic Grade Profile',
    standardRef: 'CPHEEO Storm Manual',
    designDepth: 'DN900 @ 1.8% slope',
    layers: ['RCC Slab Decking', 'DN900 Desilting Barrel', '3.4 m³/s Flow Vector'],
    profile: 'pipe_culvert',
  },
  water_leakage: {
    plateCode: 'DWG-WTR-07',
    specTitle: 'Pressurized Ductile-Iron Trunk Main Saddle Spec',
    standardRef: 'IS 8329 DI-K9',
    designDepth: '-1.35 m bedding trench',
    layers: ['Compacted Backfill', 'DI-K9 Sleeve & Collar', 'Crushed Sand Cradle'],
    profile: 'pipe_culvert',
  },
  broken_streetlight: {
    plateCode: 'DWG-ELC-03',
    specTitle: 'Feeder Pillar Circuit & Galv. Mast Foundation',
    standardRef: 'IS 1944 / IP66',
    designDepth: '9.0 m height / 1.5 m plinth',
    layers: ['90W LED Luminaire Head', '16mm² Armoured Feeder', 'M25 Footing & Earthing'],
    profile: 'pole_electrical',
  },
  garbage_dump: {
    plateCode: 'DWG-SWM-05',
    specTitle: 'Transfer Pad Sanitation & Leachate Containment',
    standardRef: 'SWM Rules 2016',
    designDepth: '240 m² zone envelope',
    layers: ['Disinfected Concrete Pad', 'Bin Bay Kerb Perimeter', 'Catch-Pit Drain Trap'],
    profile: 'surface_clearance',
  },
  illegal_dumping: {
    plateCode: 'DWG-ENC-06',
    specTitle: 'C&D Debris Haulage & Shoulder Reinstatement',
    standardRef: 'C&D Waste Rules 2016',
    designDepth: '1.2 m shoulder verge',
    layers: ['Excavated Shoulder Verge', 'Silt Barrier Kerbline', 'Bollard Demarcation'],
    profile: 'surface_clearance',
  },
  damaged_infrastructure: {
    plateCode: 'DWG-STR-09',
    specTitle: 'Footpath Slab, Guardrail & Median Structural Plate',
    standardRef: 'IRC:103-2022',
    designDepth: 'M30 precast coping',
    layers: ['MS Tubular Guardrail', 'Tactile Paver Finish', 'PCC 1:2:4 Bedding'],
    profile: 'road_cut',
  },
};

function BlueprintSvgLayers({ profile }: { profile: BlueprintCategorySpec['profile'] }) {
  if (profile === 'manhole_shaft') {
    return (
      <g stroke="#e8f3ff" fill="none" strokeWidth="1.5">
        <path d="M90 88 L470 88 M90 108 L470 108" strokeDasharray="6 4" strokeOpacity="0.55" />
        <rect x="215" y="72" width="130" height="16" stroke="#38bdf8" strokeWidth="2" />
        <path d="M232 88 L210 132 L210 218 L350 218 L350 132 L328 88" strokeWidth="1.8" />
        <path d="M120 194 L210 194 M350 194 L455 194" stroke="#38bdf8" strokeWidth="1.6" />
        <circle cx="280" cy="80" r="24" stroke="#ff6b2b" strokeDasharray="4 4" strokeWidth="1.5" />
        <path d="M268 128 L268 206" strokeDasharray="3 3" strokeOpacity="0.65" />
        <text x="364" y="84" fill="#7dd3fc" stroke="none" fontSize="10" fontFamily="monospace">
          SFRC FRAME RING (HD-20)
        </text>
        <text x="364" y="156" fill="#e8f3ff" stroke="none" fontSize="10" fontFamily="monospace">
          CHAMBER SHAFT (-4.85m)
        </text>
        <text x="115" y="182" fill="#38bdf8" stroke="none" fontSize="10" fontFamily="monospace">
          FLOW LINE -&gt;
        </text>
      </g>
    );
  }
  if (profile === 'pipe_culvert') {
    return (
      <g stroke="#e8f3ff" fill="none" strokeWidth="1.5">
        <path d="M70 86 L490 86 M70 112 L490 112" strokeOpacity="0.65" />
        <path d="M110 162 L440 182 M110 202 L440 222" stroke="#38bdf8" strokeWidth="2" />
        <ellipse cx="110" cy="182" rx="12" ry="20" stroke="#7dd3fc" strokeWidth="1.8" />
        <ellipse cx="440" cy="202" rx="12" ry="20" stroke="#7dd3fc" strokeWidth="1.8" />
        <path d="M165 178 L275 185 M270 180 L282 185 L270 190" stroke="#38bdf8" strokeWidth="1.8" />
        <rect x="242" y="128" width="54" height="44" stroke="#ff6b2b" strokeDasharray="4 3" />
        <text x="312" y="144" fill="#fdba74" stroke="none" fontSize="10" fontFamily="monospace">
          ISOLATION / BREACH ZONE
        </text>
        <text x="140" y="76" fill="#e8f3ff" stroke="none" fontSize="10" fontFamily="monospace">
          WEARING SURFACE + RCC DECK
        </text>
        <text x="140" y="232" fill="#7dd3fc" stroke="none" fontSize="10" fontFamily="monospace">
          DN900 CULVERT / TRUNK · GRADE 1.8%
        </text>
      </g>
    );
  }
  if (profile === 'pole_electrical') {
    return (
      <g stroke="#e8f3ff" fill="none" strokeWidth="1.5">
        <path d="M70 206 L490 206" strokeDasharray="6 4" strokeOpacity="0.6" />
        <path d="M220 206 L220 68 L295 54" stroke="#7dd3fc" strokeWidth="2.2" />
        <rect x="290" y="48" width="38" height="10" rx="2" stroke="#ff6b2b" strokeWidth="1.8" />
        <circle cx="309" cy="64" r="18" stroke="#38bdf8" strokeDasharray="3 3" opacity="0.6" />
        <rect x="200" y="206" width="40" height="32" stroke="#e8f3ff" />
        <rect x="115" y="158" width="36" height="48" stroke="#38bdf8" />
        <path d="M151 196 L208 196" stroke="#ff6b2b" strokeDasharray="4 3" />
        <text x="342" y="58" fill="#fdba74" stroke="none" fontSize="10" fontFamily="monospace">
          90W LED LUMINAIRE (IP66)
        </text>
        <text x="255" y="156" fill="#7dd3fc" stroke="none" fontSize="10" fontFamily="monospace">
          GALV OCTAGONAL MAST (9.0m)
        </text>
        <text x="95" y="146" fill="#e8f3ff" stroke="none" fontSize="10" fontFamily="monospace">
          FEEDER PILLAR
        </text>
      </g>
    );
  }
  if (profile === 'surface_clearance') {
    return (
      <g stroke="#e8f3ff" fill="none" strokeWidth="1.5">
        <polygon points="100,190 280,120 460,190 280,248" stroke="#7dd3fc" strokeWidth="1.8" />
        <polygon points="165,186 280,142 395,186 280,224" stroke="#ff6b2b" strokeDasharray="5 4" strokeWidth="1.6" />
        <circle cx="280" cy="184" r="22" stroke="#ff6b2b" strokeWidth="1.8" />
        <path d="M100 100 L145 100 M100 100 L100 130" strokeOpacity="0.6" />
        <text x="155" y="92" fill="#e8f3ff" stroke="none" fontSize="10" fontFamily="monospace">
          SANITATION CLEARANCE ENVELOPE
        </text>
        <text x="320" y="128" fill="#fdba74" stroke="none" fontSize="10" fontFamily="monospace">
          HOTSPOT FOOTPRINT
        </text>
      </g>
    );
  }
  // road_cut default (pothole / structural)
  return (
    <g stroke="#e8f3ff" fill="none" strokeWidth="1.5">
      <polygon points="105,112 280,64 455,112 280,160" fill="rgba(56,189,248,0.12)" stroke="#7dd3fc" strokeWidth="1.8" />
      <polygon points="105,138 280,90 455,138 280,186" stroke="#e8f3ff" strokeOpacity="0.65" />
      <polygon points="105,168 280,120 455,168 280,216" stroke="#e8f3ff" strokeDasharray="4 3" strokeOpacity="0.48" />
      <path d="M225 102 L262 92 L310 108 L272 120 Z" stroke="#ff6b2b" fill="rgba(255,79,0,0.22)" strokeWidth="2" />
      <text x="336" y="76" fill="#7dd3fc" stroke="none" fontSize="10" fontFamily="monospace">
        40mm BC WEARING COURSE
      </text>
      <text x="336" y="198" fill="#e8f3ff" stroke="none" fontSize="10" fontFamily="monospace">
        WMM SUBBASE + TACK SEAL
      </text>
      <text x="86" y="84" fill="#fdba74" stroke="none" fontSize="10" fontFamily="monospace">
        MILLED PATCH CUT
      </text>
    </g>
  );
}

/** Hero Mode 3: Exploded Prussian Cyanotype Subsurface & Road CAD Stage */
export function SubsurfaceBlueprintHero({
  cityName,
  topUrgent,
  wardsCount,
}: {
  cityName: string;
  topUrgent?: CivicReport;
  wardsCount: number;
}) {
  return (
    <div className="cyanotype-deck relative h-full w-full overflow-hidden rounded-none border-0">
      {/* Top Drafting Margin & Coordinate Scale */}
      <div className="flex items-center justify-between border-b border-sky-300/20 bg-[#051b38]/85 px-4 py-2 font-mono text-[10px] text-sky-200">
        <span className="font-semibold tracking-wider text-white">
          BLUEPRINT SYS // {cityName.toUpperCase()} SUBSURFACE CAD
        </span>
        <span className="hidden text-sky-300 sm:inline">
          SCALE 1:50 · GRID {wardsCount} WARDS · ISO_VIEW
        </span>
      </div>

      {/* Exploded Street + Culvert + Manholes Isometric CAD SVG */}
      <svg
        viewBox="0 0 800 420"
        className="h-[calc(100%-34px)] w-full select-none"
        role="img"
        aria-label={`Prussian cyanotype subsurface CAD blueprint for ${cityName}`}
      >
        <defs>
          <pattern id="bpMinorGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(186,230,253,0.08)" strokeWidth="0.8" />
          </pattern>
        </defs>
        <rect width="800" height="420" fill="url(#bpMinorGrid)" />

        {/* Coordinate Frame Ticks */}
        <path d="M24 14 L776 14 M24 14 L24 396" stroke="rgba(186,230,253,0.3)" strokeWidth="1" />
        <text x="36" y="30" fill="#7dd3fc" fontSize="10" fontFamily="monospace">0m</text>
        <text x="200" y="30" fill="#7dd3fc" fontSize="10" fontFamily="monospace">100m</text>
        <text x="390" y="30" fill="#7dd3fc" fontSize="10" fontFamily="monospace">200m</text>
        <text x="590" y="30" fill="#7dd3fc" fontSize="10" fontFamily="monospace">X-COORDS</text>

        {/* Upper Isometric Road Crossroad Slab */}
        <polygon
          points="385,48 565,134 385,220 205,134"
          fill="rgba(224,242,254,0.09)"
          stroke="#e0f2fe"
          strokeWidth="1.8"
        />
        <polygon
          points="205,134 385,220 385,244 205,158"
          fill="rgba(14,165,233,0.14)"
          stroke="#bae6fd"
          strokeWidth="1.4"
        />
        <polygon
          points="385,220 565,134 565,158 385,244"
          fill="rgba(7,89,133,0.28)"
          stroke="#bae6fd"
          strokeWidth="1.4"
        />
        {/* Road Zebra Crossing Hatching */}
        <path d="M312 108 L345 124 M324 102 L357 118 M422 102 L455 118 M434 108 L467 124" stroke="#e0f2fe" strokeWidth="2.5" strokeOpacity="0.8" />

        {/* Subbase Aggregate Bedding Layer */}
        <polygon
          points="205,172 385,258 565,172 565,190 385,276 205,190"
          fill="rgba(125,211,252,0.08)"
          stroke="#7dd3fc"
          strokeDasharray="5 4"
          strokeWidth="1.2"
        />

        {/* Storm Drain DN900 Pipe Passing Through Subbase */}
        <path d="M295 234 L415 292" stroke="#38bdf8" strokeWidth="14" strokeOpacity="0.28" strokeLinecap="round" />
        <path d="M295 227 L415 285 M295 241 L415 299" stroke="#e0f2fe" strokeWidth="1.6" />
        <ellipse cx="415" cy="292" rx="6" ry="8" fill="#082f49" stroke="#7dd3fc" strokeWidth="1.6" />

        {/* Underground Manhole Nodes #MH-401, #MH-402, #MH-403 */}
        <g stroke="#e0f2fe" strokeWidth="1.4" fill="rgba(12,74,110,0.45)">
          <path d="M180 304 L385 398 L575 304 M245 274 L510 342" fill="none" stroke="#38bdf8" strokeWidth="3.5" strokeOpacity="0.55" />
          {/* #MH-401 */}
          <rect x="208" y="255" width="32" height="54" rx="4" />
          <ellipse cx="224" cy="255" rx="16" ry="7" fill="#0a2e5c" />
          {/* #MH-402 (Urgent Open Manhole Node) */}
          <rect x="369" y="308" width="34" height="62" rx="4" stroke="#ff6b2b" strokeWidth="2" />
          <ellipse cx="386" cy="308" rx="17" ry="8" fill="#ff4f00" fillOpacity="0.35" stroke="#ff6b2b" />
          {/* #MH-403 */}
          <rect x="524" y="246" width="32" height="54" rx="4" />
          <ellipse cx="540" cy="246" rx="16" ry="7" fill="#0a2e5c" />
        </g>

        {/* CAD Dimension Callout Leader Lines */}
        <g stroke="rgba(224,242,254,0.75)" strokeWidth="1" fill="none">
          <path d="M510 112 L582 88 L610 88" />
          <path d="M540 162 L588 142 L610 142" />
          <path d="M415 292 L572 202 L610 202" />
          <path d="M224 282 L145 256 L115 256" />
        </g>
        <g fill="#e8f3ff" fontSize="10.5" fontFamily="monospace">
          <text x="616" y="92">ASPHALT COURSE · 75MM</text>
          <text x="616" y="146">HYDRAULIC GRADE · 1.8%</text>
          <text x="616" y="206" fill="#7dd3fc">CULVERT DN900 · 3.4 m³/s</text>
          <text x="36" y="252" fill="#7dd3fc">NODE #MH-401</text>
          <text x="415" y="348" fill="#fdba74" fontWeight="bold">#MH-402 (-4.85m)</text>
          <text x="562" y="274" fill="#7dd3fc">#MH-403</text>
        </g>

        {/* Embossed Architectural Seal (Bottom Right) */}
        <g transform="translate(718, 336)">
          <circle r="38" fill="rgba(5,27,56,0.72)" stroke="#7dd3fc" strokeWidth="1.2" strokeDasharray="3 2" />
          <circle r="30" fill="none" stroke="rgba(224,242,254,0.65)" strokeWidth="1" />
          <text y="-6" textAnchor="middle" fill="#e8f3ff" fontSize="8" fontFamily="monospace" fontWeight="bold">
            CIVIC
          </text>
          <text y="5" textAnchor="middle" fill="#7dd3fc" fontSize="7" fontFamily="monospace">
            ENG. SEAL
          </text>
          <text y="16" textAnchor="middle" fill="#e8f3ff" fontSize="7" fontFamily="monospace">
            REV 4.2
          </text>
        </g>
      </svg>

      {/* Pinned Top-Left Cyanotype Spec Callout Linking Live Ticket */}
      {topUrgent && (
        <Link
          href={`/reports/${topUrgent.id}`}
          className="group absolute top-11 left-3 z-10 max-w-[215px] rounded-xl border border-sky-300/40 bg-[#051b38]/90 p-2.5 backdrop-blur-md transition hover:border-[#ff6b2b] sm:top-12 sm:left-4 sm:max-w-[245px] sm:p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#ff6b2b]">
              <ShieldAlert className="h-3 w-3" />
              {topUrgent.ticket_code}
            </span>
            <span className="rounded border border-sky-300/40 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-200">
              {topUrgent.urgency_score}/100
            </span>
          </div>
          <p className="mt-1 truncate text-xs font-semibold text-white group-hover:text-sky-200">
            {topUrgent.title}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-sky-300">
            Inspect Subsurface Spec →
          </p>
        </Link>
      )}
    </div>
  );
}

/** Ticket Detail CAD Spec Plate above / beside BoQ */
export function TicketRepairBlueprintCard({ report }: { report: CivicReport }) {
  const spec = BLUEPRINT_SPECS[report.category] || BLUEPRINT_SPECS.damaged_infrastructure;
  const boqTotal = report.boq_estimate?.total_estimate_inr ?? report.repair_cost_inr ?? 0;

  return (
    <section className="cyanotype-deck overflow-hidden p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/20 pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300">
            <Compass className="h-3.5 w-3.5" />
            {spec.plateCode} · Cyanotype Field Spec
          </span>
          <h2 className="mt-0.5 text-base font-bold text-white">{spec.specTitle}</h2>
        </div>
        <span className="rounded-full border border-sky-300/35 bg-[#051b38]/80 px-3 py-1 font-mono text-[11px] font-semibold text-sky-200">
          {spec.standardRef}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
        <div className="overflow-hidden rounded-xl border border-sky-200/20 bg-[#051b38]/65 p-2 lg:col-span-7">
          <svg
            viewBox="0 0 560 250"
            className="h-48 w-full select-none sm:h-52"
            role="img"
            aria-label={`${spec.specTitle} technical diagram`}
          >
            <path d="M16 14 L544 14 M16 14 L16 238" stroke="rgba(186,230,253,0.28)" strokeWidth="1" />
            <BlueprintSvgLayers profile={spec.profile} />
            <text x="26" y="232" fill="#7dd3fc" fontSize="9.5" fontFamily="monospace">
              REF {report.ticket_code} · {report.ward_id} · {spec.designDepth}
            </text>
          </svg>
        </div>

        <div className="space-y-2.5 lg:col-span-5">
          <div className="rounded-xl border border-sky-200/20 bg-[#051b38]/70 p-3">
            <p className="font-mono text-[10px] uppercase text-sky-300">Layered Execution Assembly</p>
            <ul className="mt-2 space-y-1.5 font-mono text-[11px] text-sky-50">
              {spec.layers.map((layer, idx) => (
                <li key={layer} className="flex items-center gap-2">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-sky-300/40 text-[9px] text-sky-200">
                    0{idx + 1}
                  </span>
                  <span>{layer}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-xs">
            <div className="rounded-xl border border-sky-200/20 bg-[#051b38]/70 p-3">
              <p className="text-[10px] text-sky-300">DESIGN ENVELOPE</p>
              <p className="mt-0.5 font-semibold text-white">
                {report.boq_estimate?.estimated_dimensions || spec.designDepth}
              </p>
            </div>
            <div className="rounded-xl border border-sky-200/20 bg-[#051b38]/70 p-3">
              <p className="text-[10px] text-sky-300">BOQ ESTIMATE</p>
              <p className="mt-0.5 font-bold text-[#ff6b2b]">
                ₹{boqTotal.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Onboarding White-Label Polygon CAD Blueprint Plate */
export function WardGeoJsonCadPreview({
  cityName,
  municipalBody,
  slaHours,
  wards,
}: {
  cityName: string;
  municipalBody: string;
  slaHours: number;
  wards: Array<{
    code: string;
    name: string;
    zone: string;
    center_lat: number;
    center_lng: number;
    polygon?: Array<[number, number]>;
  }>;
}) {
  const defaultPolys: typeof wards = [
    {
      code: 'HYD-W01',
      name: 'Banjara Hills Sector',
      zone: 'Central Zone',
      center_lat: 17.415,
      center_lng: 78.434,
      polygon: [
        [17.425, 78.42],
        [17.428, 78.448],
        [17.405, 78.45],
        [17.402, 78.421],
      ],
    },
    {
      code: 'HYD-W02',
      name: 'Madhapur IT Corridor',
      zone: 'West Zone',
      center_lat: 17.448,
      center_lng: 78.391,
      polygon: [
        [17.46, 78.378],
        [17.462, 78.408],
        [17.436, 78.41],
        [17.434, 78.379],
      ],
    },
  ];
  const activeWards = wards.length > 0 ? wards : defaultPolys;

  const allPts = activeWards.flatMap((w) =>
    w.polygon && w.polygon.length > 0 ? w.polygon : [[w.center_lat, w.center_lng] as [number, number]]
  );
  const minLat = Math.min(...allPts.map((p) => p[0]));
  const maxLat = Math.max(...allPts.map((p) => p[0]));
  const minLng = Math.min(...allPts.map((p) => p[1]));
  const maxLng = Math.max(...allPts.map((p) => p[1]));
  const latSpan = Math.max(0.01, maxLat - minLat);
  const lngSpan = Math.max(0.01, maxLng - minLng);

  const project = (lat: number, lng: number): [number, number] => {
    const x = 68 + ((lng - minLng) / lngSpan) * 424;
    const y = 186 - ((lat - minLat) / latSpan) * 140;
    return [x, y];
  };

  return (
    <div className="cyanotype-deck relative h-64 w-full overflow-hidden rounded-2xl p-3">
      <div className="flex items-center justify-between border-b border-sky-200/20 pb-1.5 font-mono text-[10px] text-sky-200">
        <span className="inline-flex items-center gap-1.5 font-semibold text-white">
          <Layers className="h-3 w-3 text-sky-300" />
          GEOJSON CAD GRID · {cityName.toUpperCase()} ({activeWards.length} POLYGONS)
        </span>
        <span className="text-sky-300">SLA ≤ {slaHours}H</span>
      </div>

      <svg
        viewBox="0 0 560 230"
        className="h-[calc(100%-26px)] w-full select-none"
        role="img"
        aria-label={`CAD blueprint polygon boundaries for ${cityName}`}
      >
        <path d="M24 14 L536 14 M24 14 L24 218" stroke="rgba(186,230,253,0.3)" strokeWidth="1" />
        <text x="32" y="212" fill="#7dd3fc" fontSize="9" fontFamily="monospace">
          LAT {minLat.toFixed(3)}..{maxLat.toFixed(3)} · LNG {minLng.toFixed(3)}..{maxLng.toFixed(3)}
        </text>

        {activeWards.map((w, idx) => {
          const coords = (w.polygon || []).map(([la, ln]) => project(la, ln));
          const ptsStr = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
          const [cx, cy] = project(w.center_lat, w.center_lng);
          const strokeCol = idx % 2 === 0 ? '#7dd3fc' : '#ff6b2b';
          return (
            <g key={w.code}>
              {ptsStr && (
                <polygon
                  points={ptsStr}
                  fill={idx % 2 === 0 ? 'rgba(56,189,248,0.14)' : 'rgba(255,79,0,0.12)'}
                  stroke={strokeCol}
                  strokeWidth="1.8"
                />
              )}
              {coords.map(([vx, vy], vi) => (
                <rect
                  key={vi}
                  x={vx - 2.5}
                  y={vy - 2.5}
                  width="5"
                  height="5"
                  fill="#051b38"
                  stroke="#e8f3ff"
                  strokeWidth="1"
                />
              ))}
              <circle cx={cx} cy={cy} r="3.5" fill={strokeCol} stroke="#ffffff" strokeWidth="1.2" />
              <text
                x={cx}
                y={cy - 9}
                textAnchor="middle"
                fill="#ffffff"
                fontSize="10"
                fontFamily="monospace"
                fontWeight="bold"
              >
                {w.code}
              </text>
            </g>
          );
        })}

        <text x="530" y="212" textAnchor="end" fill="#e8f3ff" fontSize="9" fontFamily="monospace">
          {wards.length > 0 ? 'VALIDATED POLYGONS' : 'SAMPLE PREVIEW'} · {(municipalBody.match(/\(([^)]+)\)/)?.[1] || municipalBody).slice(0, 18)}
        </text>
      </svg>
    </div>
  );
}
