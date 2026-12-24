'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Globe2,
  Layers,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { CivicMap } from '@/components/CivicMap';
import { WardGeoJsonCadPreview } from '@/components/CyanotypeBlueprint';
import { InvestorRoiSimulator } from '@/components/InvestorRoiSimulator';
import { apiFetch, type AnalyticsPayload, type WardMetrics } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface TenantItem {
  tenant_id: string;
  city_name: string;
  municipal_body: string;
  state_name: string;
  subdomain: string;
  plan_tier: 'pilot' | 'metro' | 'state_grid';
  ward_count: number;
  sla_critical_hours: number;
  departments: string[];
  cpgrams_state_code: string;
}

interface ValidatedWardPreview {
  code: string;
  name: string;
  zone: string;
  department_head: string;
  population: number;
  center_lat: number;
  center_lng: number;
  vertices: number;
  polygon: Array<[number, number]>;
}

interface SaasBillingInfo {
  sac_code: string;
  gst_rate_pct: number;
  payment_gateway_mode: string;
  plans: Array<{
    id: 'pilot' | 'metro' | 'state_grid';
    name: string;
    price_per_ward_month_inr: number;
    min_wards: number;
    included_vision_scans: number;
    features: string[];
  }>;
  usage_metering: {
    active_tenants: number;
    active_wards: number;
    vision_ai_scans_mtd: number;
    proactive_sensor_events_mtd: number;
    audit_chain_blocks: number;
    cpgrams_synced_records: number;
    encrypted_state_storage_kb: number;
  };
}

interface CheckoutQuote {
  order_id: string;
  invoice_no: string;
  gateway_key_id: string;
  plan: string;
  billing_cycle: string;
  ward_count: number;
  breakdown: {
    gross_subtotal_inr: number;
    discount_inr: number;
    taxable_amount_inr: number;
    gst_18_pct_inr: number;
    total_payable_inr: number;
  };
  invoice_text: string;
}

export default function CityOnboardingAndBillingPage() {
  const { user } = useAuth();
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [cityName, setCityName] = useState('Hyderabad');
  const [municipalBody, setMunicipalBody] = useState(
    'Greater Hyderabad Municipal Corporation (GHMC)'
  );
  const [stateName, setStateName] = useState('Telangana');
  const [slaHours, setSlaHours] = useState(6);
  const [departmentsText, setDepartmentsText] = useState(
    'Roads & Bridges (GHMC), Stormwater & Nala Wing, HMWSSB Water Supply, Swachh Hyderabad SWM, Smart Street Lighting'
  );
  const [geojsonText, setGeojsonText] = useState('');
  const [previewWards, setPreviewWards] = useState<ValidatedWardPreview[]>([]);
  const [previewSubdomain, setPreviewSubdomain] = useState<string | null>(null);
  const [onboardStatus, setOnboardStatus] = useState<string | null>(null);

  // Billing state
  const [billing, setBilling] = useState<SaasBillingInfo | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<'pilot' | 'metro' | 'state_grid'>('metro');
  const [wardCount, setWardCount] = useState(24);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [gstin, setGstin] = useState('36AAAGH0182M1Z9');
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [previewMode, setPreviewMode] = useState<'map' | 'cad'>('map');

  const loadInitial = useCallback(async () => {
    const [tenRes, billRes, anaRes] = await Promise.all([
      apiFetch<{ tenants: TenantItem[]; sample_geojson: unknown }>('/api/tenants/onboard'),
      apiFetch<SaasBillingInfo>('/api/saas/billing'),
      apiFetch<AnalyticsPayload>('/api/gis/analytics?city=all').catch(() => null),
    ]);
    setTenants(tenRes.tenants);
    setGeojsonText(JSON.stringify(tenRes.sample_geojson, null, 2));
    setBilling(billRes);
    if (anaRes) setAnalytics(anaRes);
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const handleValidateOrActivate = async (commit: boolean) => {
    setOnboardStatus(null);
    try {
      const parsedGeo = JSON.parse(geojsonText);
      if (commit && user?.role !== 'authority') {
        setOnboardStatus('Authority sign-in required at /login to activate a municipal tenant.');
        return;
      }
      const res = await apiFetch<{
        mode: string;
        tenant: TenantItem;
        validated_wards: ValidatedWardPreview[];
      }>('/api/tenants/onboard', {
        method: 'POST',
        body: JSON.stringify({
          city_name: cityName,
          municipal_body: municipalBody,
          state_name: stateName,
          plan_tier: selectedPlan,
          sla_critical_hours: slaHours,
          departments: departmentsText.split(',').map((s) => s.trim()),
          geojson: parsedGeo,
          commit,
        }),
      });
      setPreviewWards(res.validated_wards);
      setPreviewSubdomain(res.tenant.subdomain);
      if (res.mode === 'committed') {
        setOnboardStatus(
          `Activated white-label municipal grid https://${res.tenant.subdomain} with ${res.validated_wards.length} GeoJSON polygon wards.`
        );
        loadInitial();
      } else {
        setOnboardStatus(
          `Validated ${res.validated_wards.length} GeoJSON Polygon ward boundaries for https://${res.tenant.subdomain}.`
        );
      }
    } catch (err) {
      setOnboardStatus(err instanceof Error ? err.message : 'Invalid GeoJSON payload');
    }
  };

  const handleGenerateOrder = async () => {
    const res = await apiFetch<CheckoutQuote>('/api/saas/billing', {
      method: 'POST',
      body: JSON.stringify({
        plan_id: selectedPlan,
        ward_count: wardCount,
        billing_cycle: billingCycle,
        municipal_body: municipalBody,
        gstin,
      }),
    });
    setQuote(res);
  };

  const downloadInvoice = () => {
    if (!quote) return;
    const blob = new Blob([quote.invoice_text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${quote.invoice_no}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const mapWards: WardMetrics[] = previewWards.map((w, i) => ({
    id: `preview-${i}`,
    code: w.code,
    name: w.name,
    zone: w.zone,
    city: cityName,
    department_head: w.department_head,
    center_lat: w.center_lat,
    center_lng: w.center_lng,
    radius_meters: 1500,
    population: w.population,
    total_reports: 0,
    open_reports: 0,
    resolved_reports: 0,
    urgent_reports: 0,
    avg_open_urgency: null,
    polygon: w.polygon,
  }));

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-4 pt-24 pb-28 sm:px-6 md:pb-12">
      <div className="border-b border-slate-900/10 pb-5">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-teal-800">
          [ B2G Multi-Tenant GovTech SaaS ] Self-Serve ULB Onboarding &amp; Metering
        </span>
        <h1 className="mt-1 font-display text-3xl font-semibold text-slate-900 sm:text-4xl">
          City <em className="font-serif-accent text-[#ff4f00]">onboarding</em> &amp; SaaS billing
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Import municipal Ward GeoJSON polygons, configure department SLAs, monitor cloud metering, and generate GST-compliant ULB subscription orders.
        </p>
      </div>

      {/* Live Usage Metering Strip */}
      {billing && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="oled-screen p-4">
            <p className="text-[11px] font-medium text-slate-400">Active ULB Tenants</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-white">
              {tenants.length || billing.usage_metering.active_tenants}
            </p>
          </div>
          <div className="oled-screen p-4">
            <p className="text-[11px] font-medium text-slate-400">Polygon Wards</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#ff6b2b]">
              {billing.usage_metering.active_wards}
            </p>
          </div>
          <div className="oled-screen p-4">
            <p className="text-[11px] font-medium text-slate-400">Vision AI Scans (MTD)</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-cyan-300">
              {billing.usage_metering.vision_ai_scans_mtd.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="oled-screen p-4">
            <p className="text-[11px] font-medium text-slate-400">SHA-256 Audit Blocks</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400">
              {billing.usage_metering.audit_chain_blocks}
            </p>
          </div>
          <div className="oled-screen p-4">
            <p className="text-[11px] font-medium text-slate-400">CPGRAMS Synced</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-amber-300">
              {billing.usage_metering.cpgrams_synced_records}
            </p>
          </div>
          <div className="oled-screen p-4">
            <p className="text-[11px] font-medium text-slate-400">Encrypted Store</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-100">
              {billing.usage_metering.encrypted_state_storage_kb} KB
            </p>
          </div>
        </section>
      )}

      {/* Self-Serve City GeoJSON Onboarding Studio */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="vg-panel space-y-4 p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-900/10 pb-3">
            <div className="flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-[#ff4f00]" />
              <h2 className="text-base font-semibold text-slate-900">
                1. Municipal Tenant &amp; Ward GeoJSON Studio
              </h2>
            </div>
            <label className="vg-btn-glass min-h-8 cursor-pointer px-3 text-xs">
              Import .geojson
              <input
                type="file"
                accept=".json,.geojson,application/geo+json,application/json"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setGeojsonText(await f.text());
                }}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-[11px] font-medium text-slate-600">City Name</label>
              <input
                type="text"
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                className="vg-input mt-1 min-h-9 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600">State</label>
              <input
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="vg-input mt-1 min-h-9 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600">Critical SLA (Hours)</label>
              <input
                type="number"
                min={2}
                max={48}
                value={slaHours}
                onChange={(e) => setSlaHours(Number(e.target.value))}
                className="vg-input mt-1 min-h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-600">
              Municipal Corporation / ULB Title
            </label>
            <input
              type="text"
              value={municipalBody}
              onChange={(e) => setMunicipalBody(e.target.value)}
              className="vg-input mt-1 min-h-9 text-xs"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-600">
              Engineering Departments (comma-separated)
            </label>
            <input
              type="text"
              value={departmentsText}
              onChange={(e) => setDepartmentsText(e.target.value)}
              className="vg-input mt-1 min-h-9 text-xs"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-600">
              Ward Boundaries (GeoJSON FeatureCollection — Polygon / MultiPolygon)
            </label>
            <textarea
              rows={7}
              value={geojsonText}
              onChange={(e) => setGeojsonText(e.target.value)}
              className="vg-input mt-1 font-mono text-[11px] leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => handleValidateOrActivate(false)}
              className="vg-btn-glass text-xs"
            >
              <Layers className="h-3.5 w-3.5 text-cyan-700" />
              Validate GeoJSON &amp; Preview Map
            </button>
            <button
              type="button"
              onClick={() => handleValidateOrActivate(true)}
              className="vg-btn-primary text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Activate Municipal Tenant
            </button>
          </div>

          {onboardStatus && (
            <div className="rounded-xl border border-emerald-700/25 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
              {onboardStatus}
            </div>
          )}
        </div>

        {/* Right: Polygon Map Preview + Active Tenants */}
        <div className="space-y-5 lg:col-span-6">
          <div className="vg-panel p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  White-Label Spatial Polygon Preview
                </h3>
                {previewSubdomain && (
                  <span className="rounded-full border border-teal-700/25 bg-teal-50 px-3 py-0.5 font-mono text-xs font-medium text-teal-800">
                    https://{previewSubdomain}
                  </span>
                )}
              </div>
              <div className="ios-seg-track flex p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode('map')}
                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    previewMode === 'map' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Street Map
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('cad')}
                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    previewMode === 'cad' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  CAD Blueprint
                </button>
              </div>
            </div>
            {previewMode === 'cad' ? (
              <WardGeoJsonCadPreview
                cityName={cityName}
                municipalBody={municipalBody}
                slaHours={slaHours}
                wards={mapWards}
              />
            ) : (
              <CivicMap
                wards={mapWards}
                showWards={true}
                showHotspots={false}
                center={
                  mapWards[0]
                    ? [mapWards[0].center_lat, mapWards[0].center_lng]
                    : [17.434, 78.415]
                }
                zoom={12}
                heightClass="h-64"
              />
            )}
          </div>

          <div className="vg-panel p-5">
            <h3 className="border-b border-slate-900/10 pb-2.5 text-sm font-semibold text-slate-900">
              Live Onboarded Municipal Grids ({tenants.length})
            </h3>
            <div className="mt-3 space-y-2.5">
              {tenants.map((t) => (
                <div
                  key={t.tenant_id}
                  className="vg-cell flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {t.city_name} · <span className="font-normal text-slate-600">{t.municipal_body}</span>
                    </p>
                    <p className="font-mono text-[11px] text-teal-800">
                      https://{t.subdomain} · {t.ward_count} wards · Critical SLA {t.sla_critical_hours}h ·{' '}
                      {t.cpgrams_state_code}
                    </p>
                  </div>
                  <span className="rounded-full border border-emerald-700/25 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-800">
                    {t.plan_tier.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* B2G SaaS Pricing Tiers & Razorpay / GST Pro-Forma Invoice Generator */}
      {billing && (
        <section className="vg-panel space-y-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#ff4f00]" />
                <h2 className="text-lg font-semibold text-slate-900">
                  2. B2G SaaS Plans, Ward Licensing &amp; GST Pro-Forma Checkout
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                {billing.sac_code} · {billing.gst_rate_pct}% IGST · Gateway: {billing.payment_gateway_mode}
              </p>
            </div>

            <div className="ios-seg-track flex p-1">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                  billingCycle === 'monthly'
                    ? 'bg-[#0b2b26] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                  billingCycle === 'annual'
                    ? 'bg-[#ff4f00] font-semibold text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Annual (15% ULB Grant Rebate)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {billing.plans.map((p) => {
              const active = selectedPlan === p.id;
              const effectiveMonthly =
                billingCycle === 'annual'
                  ? Math.round(p.price_per_ward_month_inr * 0.85)
                  : p.price_per_ward_month_inr;
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    setSelectedPlan(p.id);
                    if (wardCount < p.min_wards) setWardCount(p.min_wards);
                  }}
                  className={`vg-cell cursor-pointer space-y-3 p-5 transition ${
                    active
                      ? 'border-[#ff4f00]/70 bg-orange-50/75 ring-1 ring-[#ff4f00]/20'
                      : 'hover:border-slate-900/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900">{p.name}</h3>
                    <div className="flex items-center gap-1.5">
                      {billingCycle === 'annual' && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                          15% OFF
                        </span>
                      )}
                      {active && <CheckCircle2 className="h-4 w-4 text-[#ff4f00]" />}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <p className="font-mono text-2xl font-bold text-[#0b2b26]">
                      ₹{effectiveMonthly.toLocaleString('en-IN')}
                      <span className="text-xs font-normal text-slate-500"> / ward / mo</span>
                    </p>
                    {billingCycle === 'annual' && (
                      <span className="font-mono text-xs text-slate-400 line-through">
                        ₹{p.price_per_ward_month_inr.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-slate-600">
                    {billingCycle === 'annual'
                      ? `Billed ₹${(effectiveMonthly * 12).toLocaleString('en-IN')}/ward/yr · `
                      : ''}
                    Min {p.min_wards} wards · {p.included_vision_scans.toLocaleString('en-IN')} Vision AI scans/mo
                  </p>
                  <ul className="space-y-1.5 border-t border-slate-900/10 pt-3 text-xs text-slate-700">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 items-end gap-4 border-t border-slate-900/10 pt-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <label className="text-xs font-medium text-slate-700">
                Licensed Municipal Wards: <strong className="font-mono text-[#0b2b26]">{wardCount}</strong>
              </label>
              <input
                type="range"
                min={4}
                max={250}
                value={wardCount}
                onChange={(e) => setWardCount(Number(e.target.value))}
                className="mt-2 w-full accent-[#ff4f00]"
              />
            </div>
            <div className="md:col-span-4">
              <label className="text-xs font-medium text-slate-700">Municipal GSTIN / TAN</label>
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                className="vg-input mt-1 min-h-9 font-mono text-xs"
              />
            </div>
            <div className="md:col-span-4">
              <button
                type="button"
                onClick={handleGenerateOrder}
                className="vg-btn-primary w-full whitespace-normal text-center text-xs"
              >
                <Receipt className="h-4 w-4" />
                Generate Razorpay Order &amp; GST Invoice
              </button>
            </div>
          </div>

          {quote && (
            <div className="oled-screen space-y-3 border-emerald-400/35 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Building2 className="h-4 w-4 text-[#ff6b2b]" />
                  Order <span className="font-mono text-cyan-300">{quote.order_id}</span> · Invoice{' '}
                  <span className="font-mono text-[#ff6b2b]">{quote.invoice_no}</span>
                </div>
                <button
                  type="button"
                  onClick={downloadInvoice}
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-medium text-white transition hover:bg-white/15"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download GST Pro-Forma (.TXT)
                </button>
              </div>
              <pre className="overflow-x-auto whitespace-pre font-mono text-[11px] leading-relaxed text-slate-200">
                {quote.invoice_text}
              </pre>
            </div>
          )}
        </section>
      )}

      {/* B2G Scale & Taxpayer ROI Model */}
      <InvestorRoiSimulator analytics={analytics} />
    </div>
  );
}
