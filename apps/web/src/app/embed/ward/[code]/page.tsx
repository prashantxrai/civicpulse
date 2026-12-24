import { notFound } from 'next/navigation';
import { loadState, stripEmbedding } from '@/lib/server/store';

export const dynamic = 'force-dynamic';

export default async function EmbedWardWidgetPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const state = await loadState();
  const ward = state.wards.find((w) => w.code.toLowerCase() === code.toLowerCase());
  if (!ward) return notFound();

  const reports = state.reports.filter((r) => r.ward_id === ward.id).map(stripEmbedding);
  const resolved = reports.filter((r) => r.status === 'verified_resolved').length;
  const open = reports.length - resolved;
  const resPct = reports.length > 0 ? Math.round((resolved / reports.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#150b04] p-4 text-white">
      <div className="mx-auto max-w-md rounded-2xl border border-[#e8b48a]/30 bg-[#211209] p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#e8b48a]">
            CivicPulse Open Ward Widget
          </span>
          <span className="font-mono text-[10px] text-[#30d158]">● LIVE</span>
        </div>
        <h1 className="mt-1.5 font-display text-xl font-bold text-white">
          {ward.name}{' '}
          <span className="font-mono text-xs font-normal text-white/60">
            {ward.code} · {ward.city || 'Bengaluru'}
          </span>
        </h1>
        <p className="text-xs text-white/60">{ward.zone} · Head: {ward.department_head}</p>

        <div className="mt-4 grid grid-cols-3 gap-2.5 text-center font-mono">
          <div className="rounded-xl border border-white/10 bg-[#150b04]/80 p-3">
            <p className="text-[10px] text-white/50">OPEN</p>
            <p className="mt-1 text-xl font-bold text-[#e8b48a]">{open}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#150b04]/80 p-3">
            <p className="text-[10px] text-white/50">VERIFIED</p>
            <p className="mt-1 text-xl font-bold text-[#30d158]">{resolved}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#150b04]/80 p-3">
            <p className="text-[10px] text-white/50">RATE</p>
            <p className="mt-1 text-xl font-bold text-white">{resPct}%</p>
          </div>
        </div>
      </div>
    </div>
  );
}
