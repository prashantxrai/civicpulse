import type { BoqEstimate, BoqLineItem } from '@/lib/api';

const SEVERITY_SCALE: Record<string, number> = {
  low: 0.6,
  medium: 0.85,
  high: 1.0,
  critical: 1.45,
};

interface CategorySorTemplate {
  baseDimensions: string;
  baseLaborHours: number;
  crewSize: number;
  laborRatePerHourInr: number;
  equipment: string;
  sorRef: string;
  items: Array<{ item: string; unit: string; baseQty: number; unitRateInr: number }>;
}

const SOR_TEMPLATES: Record<string, CategorySorTemplate> = {
  pothole: {
    baseDimensions: '1.4m × 1.1m × 75mm carriageway patch',
    baseLaborHours: 3.5,
    crewSize: 4,
    laborRatePerHourInr: 950,
    equipment: 'Mini Tandem Vibratory Roller + Bitumen Sprayer',
    sorRef: 'CPWD-2026-RD-16.41 / BBMP Hot-Mix SOR',
    items: [
      { item: 'Bituminous Concrete (BC Grade-II Hot Mix)', unit: 'kg', baseQty: 260, unitRateInr: 68 },
      { item: 'Wet Mix Macadam (WMM) Granular Sub-base', unit: 'cu.m', baseQty: 0.35, unitRateInr: 4200 },
      { item: 'RS-1 Rapid Setting Bitumen Tack Coat', unit: 'litre', baseQty: 8, unitRateInr: 95 },
    ],
  },
  open_manhole: {
    baseDimensions: '600mm dia Heavy-Duty E600 chamber opening',
    baseLaborHours: 3.0,
    crewSize: 3,
    laborRatePerHourInr: 900,
    equipment: 'Tripod Winch + Portable Gas Detector + Barricades',
    sorRef: 'CPWD-2026-DR-19.22 / IS-12592 SFRC',
    items: [
      { item: 'Heavy-Duty SFRC Manhole Cover & Frame (E600 60MT)', unit: 'set', baseQty: 1, unitRateInr: 14800 },
      { item: 'M30 Rapid-Setting Non-Shrink Grout Collar', unit: 'bag', baseQty: 4, unitRateInr: 680 },
      { item: 'Reflective Safety Ring & Anti-Theft Hinge Pin', unit: 'unit', baseQty: 1, unitRateInr: 2400 },
    ],
  },
  water_leakage: {
    baseDimensions: '150mm DI/HDPE pressurized distribution joint',
    baseLaborHours: 4.5,
    crewSize: 4,
    laborRatePerHourInr: 1050,
    equipment: 'Dewatering Slurry Pump + Pipe Cutter + Torque Wrench',
    sorRef: 'BWSSB-2026-WS-08.14 / PHE Pipeline SOR',
    items: [
      { item: 'Ductile Iron Mechanical Repair Clamp (150mm PN16)', unit: 'unit', baseQty: 1, unitRateInr: 11200 },
      { item: 'EPDM High-Pressure Flange Gasket & SS304 Bolts', unit: 'kit', baseQty: 2, unitRateInr: 2150 },
      { item: 'Trench Backfill Granular Sand & Cold Asphalt Seal', unit: 'cu.m', baseQty: 0.8, unitRateInr: 5400 },
    ],
  },
  drainage_blockage: {
    baseDimensions: '12m stormwater inlet grate & box culvert run',
    baseLaborHours: 4.0,
    crewSize: 4,
    laborRatePerHourInr: 850,
    equipment: 'High-Pressure Jetting Suction Tanker (Super Sucker)',
    sorRef: 'CPWD-2026-SWD-21.09 / Monsoon Desilt SOR',
    items: [
      { item: 'Hydraulic Jetting & Silt Extraction Machine Hour', unit: 'hr', baseQty: 2.5, unitRateInr: 4800 },
      { item: 'Galvanized Stormwater Trash Grate Bar', unit: 'unit', baseQty: 1, unitRateInr: 6200 },
      { item: 'Inert Silt Haulage & Authorized Disposal', unit: 'MT', baseQty: 2.2, unitRateInr: 1350 },
    ],
  },
  garbage_dump: {
    baseDimensions: '4.5m roadside waste blackspot (~1.8 MT)',
    baseLaborHours: 2.5,
    crewSize: 3,
    laborRatePerHourInr: 720,
    equipment: 'Auto-Tipper Compactor + Skid Loader + Sprayer',
    sorRef: 'SWM-2026-MSW-04.03 / Swachh Bharat Urban SOR',
    items: [
      { item: 'Segregated Compactor Haulage & MRF Processing', unit: 'MT', baseQty: 1.8, unitRateInr: 3400 },
      { item: 'Bio-Enzyme & Lime Surface Sanitization Wash', unit: 'litre', baseQty: 12, unitRateInr: 185 },
      { item: 'Anti-Littering Warning Stencil & Bollard Guard', unit: 'set', baseQty: 1, unitRateInr: 2800 },
    ],
  },
  broken_streetlight: {
    baseDimensions: '9m octagonal pole · 120W IP66 smart LED luminaire',
    baseLaborHours: 2.0,
    crewSize: 2,
    laborRatePerHourInr: 980,
    equipment: 'Hydraulic Aerial Bucket Boom Van + Clamp Meter',
    sorRef: 'CPWD-2026-EL-11.07 / EESL Streetlight SOR',
    items: [
      { item: '120W IP66 Smart LED Street Luminaire (5000K)', unit: 'unit', baseQty: 1, unitRateInr: 6850 },
      { item: 'Surge-Protected Constant-Current LED Driver & Photocell', unit: 'unit', baseQty: 1, unitRateInr: 2450 },
      { item: 'Armoured 4-Core Underground Feeder Tap Cable', unit: 'metre', baseQty: 8, unitRateInr: 290 },
    ],
  },
  illegal_dumping: {
    baseDimensions: 'C&D demolition rubble pile (~3.5 MT)',
    baseLaborHours: 3.5,
    crewSize: 4,
    laborRatePerHourInr: 820,
    equipment: 'JCB Backhoe Loader + 10T Dump Tipper',
    sorRef: 'SWM-2026-CDW-09.12 / C&D Waste Rules',
    items: [
      { item: 'C&D Concrete Rubble Loading & Recycling Plant Transfer', unit: 'MT', baseQty: 3.5, unitRateInr: 2600 },
      { item: 'Shoulder Grading & Shoulder Verge Restoration', unit: 'sq.m', baseQty: 14, unitRateInr: 340 },
    ],
  },
  damaged_infrastructure: {
    baseDimensions: '4.0m precast RCC footpath slab & pedestrian kerb',
    baseLaborHours: 5.0,
    crewSize: 4,
    laborRatePerHourInr: 920,
    equipment: 'Concrete Cutter + Portable Mixer + Safety Cones',
    sorRef: 'CPWD-2026-CW-14.18 / TenderSURE Footpath SOR',
    items: [
      { item: 'Precast M35 RCC Tactile Footpath Slab (1000×600×100mm)', unit: 'nos', baseQty: 5, unitRateInr: 2350 },
      { item: 'M25 Bedding Mortar & Kerb Stone Alignment', unit: 'cu.m', baseQty: 0.6, unitRateInr: 5800 },
      { item: 'Pedestrian Guard Bollard / Rebar Grinding & Paint', unit: 'set', baseQty: 1, unitRateInr: 4200 },
    ],
  },
};

export function estimateReportBoq(params: {
  category: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  urgency_score?: number;
  title?: string;
  description?: string;
}): BoqEstimate {
  const tpl = SOR_TEMPLATES[params.category] || SOR_TEMPLATES.pothole;
  const text = `${params.title || ''} ${params.description || ''}`.toLowerCase();

  let multiplier = SEVERITY_SCALE[params.severity] || 1.0;
  if (text.includes('multiple') || text.includes('six') || text.includes('four') || text.includes('two lanes')) {
    multiplier *= 1.35;
  }

  const materials: BoqLineItem[] = tpl.items.map((it) => {
    const rawQty = it.baseQty * multiplier;
    const quantity =
      it.unit === 'set' || it.unit === 'unit' || it.unit === 'nos' || it.unit === 'kit'
        ? Math.max(1, Math.round(rawQty))
        : Number(rawQty.toFixed(1));
    const amount_inr = Math.round(quantity * it.unitRateInr);
    return {
      item: it.item,
      unit: it.unit,
      quantity,
      unit_rate_inr: it.unitRateInr,
      amount_inr,
    };
  });

  const material_subtotal_inr = materials.reduce((s, m) => s + m.amount_inr, 0);
  const labor_hours = Number((tpl.baseLaborHours * Math.max(0.8, multiplier * 0.9)).toFixed(1));
  const labor_cost_inr = Math.round(labor_hours * tpl.laborRatePerHourInr * (tpl.crewSize / 2));
  const total_estimate_inr = material_subtotal_inr + labor_cost_inr;

  return {
    estimated_dimensions: tpl.baseDimensions,
    labor_hours,
    crew_size: tpl.crewSize,
    equipment: tpl.equipment,
    materials,
    material_subtotal_inr,
    labor_cost_inr,
    total_estimate_inr,
    schedule_of_rates_ref: tpl.sorRef,
  };
}
