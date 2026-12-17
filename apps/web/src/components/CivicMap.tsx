'use client';

import dynamic from 'next/dynamic';
import type { CivicMapProps } from './CivicMapInner';

const CivicMapDynamic = dynamic(() => import('./CivicMapInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[320px] w-full items-center justify-center bg-[#070b14] text-sm text-slate-400">
      Loading Bengaluru map…
    </div>
  ),
});

export function CivicMap(props: CivicMapProps) {
  return <CivicMapDynamic {...props} />;
}
