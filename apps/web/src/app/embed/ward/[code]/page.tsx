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
    <div className="min-h-screen bg-[#f4f7f6] p-4 text-slate-900">
      <div className="spruce-deck mx-auto max-w-md p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#22d3ee]">
            CivicPulse Open Ward Widget
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            LIVE
          </span>
        </div>
        <h1 className="mt-1.5 font-display text-xl font-bold text-white">
          {ward.name}{' '}
          <span className="font-mono text-xs font-normal text-emerald-100/70">
            {ward.code} · {ward.city || 'Bengaluru'}
          </span>
        </h1>
        <p className="text-xs text-emerald-100/70">{ward.zone} · Head: {ward.department_head}</p>

        <div className="mt-4 grid grid-cols-3 gap-2.5 text-center font-mono">
          <div className="oled-screen p-3">
            <p className="text-[10px] text-slate-400">OPEN</p>
            <p className="mt-1 text-xl font-bold text-[#ff6b2b]">{open}</p>
          </div>
          <div className="oled-screen p-3">
            <p className="text-[10px] text-slate-400">VERIFIED</p>
            <p className="mt-1 text-xl font-bold text-emerald-400">{resolved}</p>
          </div>
          <div className="oled-screen p-3">
            <p className="text-[10px] text-slate-400">RATE</p>
            <p className="mt-1 text-xl font-bold text-cyan-300">{resPct}%</p>
          </div>
        </div>
      </div>
    </div>
  );
}
