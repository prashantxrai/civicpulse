import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[72vh] max-w-lg flex-col items-center justify-center px-6 pt-24 text-center">
      <div className="vg-panel w-full space-y-4 p-8">
        <Compass className="mx-auto h-10 w-10 text-[#ff4f00]" />
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-teal-800">HTTP 404</p>
        <h1 className="font-display text-2xl font-bold text-slate-900">Route Not Found</h1>
        <p className="text-xs leading-relaxed text-slate-600">
          The requested ward, ticket, or civic route does not exist on this municipal node.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link href="/" className="vg-btn-primary text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Live GIS
          </Link>
          <Link href="/report" className="vg-btn-glass text-xs">
            Report an Issue
          </Link>
        </div>
      </div>
    </div>
  );
}
