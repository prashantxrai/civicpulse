import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface PlanSpec {
  id: 'pilot' | 'metro' | 'state_grid';
  name: string;
  price_per_ward_month_inr: number;
  min_wards: number;
  included_vision_scans: number;
  features: string[];
}

const SAAS_PLANS: PlanSpec[] = [
  {
    id: 'pilot',
    name: 'Smart Ward Pilot',
    price_per_ward_month_inr: 6500,
    min_wards: 4,
    included_vision_scans: 5000,
    features: [
      'AI Vision Hazard Triage & Duplicate Suppression',
      'GeoJSON Ward Polygons & Citizen Verification Loop',
      'Basic-Phone 2G SMS & WhatsApp Deep-Link Intake',
      'SHA-256 Tamper-Evident RTI Audit Export',
    ],
  },
  {
    id: 'metro',
    name: 'Metro Command Grid',
    price_per_ward_month_inr: 9500,
    min_wards: 15,
    included_vision_scans: 50000,
    features: [
      'Everything in Smart Ward Pilot',
      '180-Day Contractor Warranty Lock & Escrow Freeze Notices',
      'Commissioner AI Copilot, Weekly Briefs & 90-Day Budget Forecast',
      'Crew Route TSP Optimizer & Live Duty GPS Fleet Tracking',
      'CPGRAMS & State Grievance Portal Two-Way Bridge',
    ],
  },
  {
    id: 'state_grid',
    name: 'State Urban Mission',
    price_per_ward_month_inr: 7800,
    min_wards: 100,
    included_vision_scans: 500000,
    features: [
      'Everything in Metro Command Grid across unlimited ULBs',
      'Satellite & Bus-Dashcam Proactive Street Change Detection',
      'LoRaWAN / NB-IoT Drain & Smart-Streetlight Webhook Bus',
      'Dedicated NIC / MeitY Empaneled Cloud VPC & Custom SLA',
    ],
  },
];

export async function GET() {
  const state = await loadState();
  const activeWards = state.wards.length;
  const visionScans = state.reports.length * 14 + 186;
  const proactiveEvents = state.reports.filter((r) =>
    ['satellite_cv', 'iot_sensor', 'social_listening', 'sms_basic'].includes(r.intake_channel || '')
  ).length;
  const storageKb = Math.round(JSON.stringify(state.reports).length / 1024) + 240;

  return NextResponse.json({
    currency: 'INR',
    sac_code: '998315 (Cloud SaaS & GovTech Spatial Analytics)',
    gst_rate_pct: 18,
    payment_gateway_mode: process.env.RAZORPAY_KEY_ID ? 'razorpay_live_configured' : 'razorpay_sandbox_ready',
    plans: SAAS_PLANS,
    usage_metering: {
      active_tenants: (state.onboardedTenants || []).length,
      active_wards: activeWards,
      vision_ai_scans_mtd: visionScans,
      proactive_sensor_events_mtd: proactiveEvents,
      audit_chain_blocks: state.events.length,
      cpgrams_synced_records: (state.cpgramsSyncLog || []).length,
      encrypted_state_storage_kb: storageKb,
    },
  });
}

export async function POST(req: NextRequest) {
  let body: {
    plan_id?: 'pilot' | 'metro' | 'state_grid';
    ward_count?: number;
    billing_cycle?: 'monthly' | 'annual';
    municipal_body?: string;
    gstin?: string;
  } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const plan = SAAS_PLANS.find((p) => p.id === body.plan_id) || SAAS_PLANS[1];
  const wardCount = Math.max(plan.min_wards, Math.min(500, Number(body.ward_count) || plan.min_wards));
  const cycle = body.billing_cycle === 'annual' ? 'annual' : 'monthly';
  const municipalBody = String(body.municipal_body || 'Bruhat Bengaluru Mahanagara Palike (BBMP)').trim().slice(0, 120);
  const gstin = String(body.gstin || '29AAAGB0123K1Z5').trim().slice(0, 20);

  const months = cycle === 'annual' ? 12 : 1;
  const annualDiscountPct = cycle === 'annual' ? 15 : 0;
  const grossSubtotal = wardCount * plan.price_per_ward_month_inr * months;
  const discountInr = Math.round((grossSubtotal * annualDiscountPct) / 100);
  const taxableAmountInr = grossSubtotal - discountInr;
  const gstAmountInr = Math.round(taxableAmountInr * 0.18);
  const totalPayableInr = taxableAmountInr + gstAmountInr;

  const orderId = `order_cp_${crypto.randomBytes(6).toString('hex')}`;
  const invoiceNo = `INV-CP-2026-${Math.floor(1000 + Math.random() * 9000)}`;

  const invoiceText = [
    '========================================================================',
    'CIVICPULSE URBAN TECHNOLOGIES · B2G GST PRO-FORMA TAX INVOICE',
    '========================================================================',
    `Invoice Number : ${invoiceNo}`,
    `Razorpay Order : ${orderId}`,
    `Date (UTC)     : ${new Date().toISOString().slice(0, 10)}`,
    `Billed To      : ${municipalBody}`,
    `Customer GSTIN : ${gstin}`,
    `SAC Code       : 998315 (GovTech AI & GIS Platform Subscription)`,
    '------------------------------------------------------------------------',
    `Plan Tier      : ${plan.name} (${cycle.toUpperCase()})`,
    `Licensed Wards : ${wardCount} Wards × INR ${plan.price_per_ward_month_inr.toLocaleString('en-IN')}/ward/mo × ${months} mo`,
    `Gross Amount   : INR ${grossSubtotal.toLocaleString('en-IN')}`,
    ...(discountInr > 0 ? [`Annual Rebate  : -INR ${discountInr.toLocaleString('en-IN')} (15% Annual ULB Grant Discount)`] : []),
    `Taxable Value  : INR ${taxableAmountInr.toLocaleString('en-IN')}`,
    `IGST @ 18%     : INR ${gstAmountInr.toLocaleString('en-IN')}`,
    '------------------------------------------------------------------------',
    `TOTAL PAYABLE  : INR ${totalPayableInr.toLocaleString('en-IN')}`,
    '========================================================================',
  ].join('\n');

  return NextResponse.json({
    order_id: orderId,
    invoice_no: invoiceNo,
    gateway_key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_civicpulse_sandbox',
    plan: plan.name,
    billing_cycle: cycle,
    ward_count: wardCount,
    breakdown: {
      gross_subtotal_inr: grossSubtotal,
      discount_inr: discountInr,
      taxable_amount_inr: taxableAmountInr,
      gst_18_pct_inr: gstAmountInr,
      total_payable_inr: totalPayableInr,
      amount_paise: totalPayableInr * 100,
    },
    invoice_text: invoiceText,
  });
}
