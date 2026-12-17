'use client';

const CORRIDOR_PILLS_A = [
  { code: 'BLR-W080', label: 'Indiranagar 100ft Rd', status: '12h SLA Active', accent: '#64d2ff' },
  { code: 'PMC-W031', label: 'Kothrud Paud Rd', status: 'Warranty Hold Enforced', accent: '#ff453a' },
  { code: 'IMC-W034', label: 'Vijay Nagar AB Rd', status: 'Feeder Crew Dispatched', accent: '#ff9f0a' },
  { code: 'BLR-W151', label: 'Koramangala 80ft Rd', status: 'DBSCAN Cluster C-02', accent: '#64d2ff' },
  { code: 'PMC-W012', label: 'Koregaon Park Lane 7', status: '6h Critical Corridor', accent: '#ff453a' },
  { code: 'IMC-W011', label: 'Rajwada Heritage Sq', status: '180d Repair Warranty', accent: '#30d158' },
];

const CORRIDOR_PILLS_B = [
  { code: '64-DIM', label: 'Cosine Image Deduplication', status: 'Zero Duplicate Truck Dispatches', accent: '#30d158' },
  { code: '45M RAD', label: 'Geo-Fenced Warranty Audit', status: 'Auto Escrow Freeze', accent: '#ff453a' },
  { code: 'WEBHOOK', label: 'WhatsApp Cloud API Intake', status: 'HMAC-SHA256 Verified', accent: '#64d2ff' },
  { code: 'AES-256', label: 'Encrypted State Snapshots', status: 'Zero Plaintext At Rest', accent: '#30d158' },
  { code: 'PWA', label: 'Offline IndexedDB Queue', status: 'Auto-Sync On Reconnect', accent: '#ff9f0a' },
  { code: 'CSV/PDF', label: 'Commissioner Audit Export', status: 'Formula-Safe RFC-4180', accent: '#64d2ff' },
];

function PillRow({
  items,
  reverse = false,
}: {
  items: typeof CORRIDOR_PILLS_A;
  reverse?: boolean;
}) {
  const repeated = [...items, ...items];
  return (
    <div className="ms-marquee-group overflow-hidden py-1.5">
      <div className={`ms-marquee-track gap-3 ${reverse ? 'ms-marquee-track--reverse' : ''}`}>
        {repeated.map((item, idx) => (
          <div
            key={`${item.code}-${idx}`}
            className="copper-surface inline-flex shrink-0 items-center gap-3 rounded-full px-4 py-2 text-xs"
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: item.accent, boxShadow: `0 0 10px ${item.accent}` }}
            />
            <span className="font-mono text-[11px] font-semibold text-[#e8b48a]">{item.code}</span>
            <span className="font-medium text-white">{item.label}</span>
            <span className="rounded-full bg-[#e8b48a]/12 px-2 py-0.5 text-[10px] text-white/80">
              {item.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CityCorridorMarquee() {
  return (
    <div
      aria-label="Live municipal corridors and platform guarantees"
      className="relative space-y-2 border-y border-[#e8b48a]/15 bg-[#150b04] py-5"
      style={{
        maskImage:
          'linear-gradient(90deg, transparent 0%, #000 8%, #000 92%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(90deg, transparent 0%, #000 8%, #000 92%, transparent 100%)',
      }}
    >
      <PillRow items={CORRIDOR_PILLS_A} />
      <PillRow items={CORRIDOR_PILLS_B} reverse />
    </div>
  );
}
