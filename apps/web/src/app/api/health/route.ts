import { NextResponse } from 'next/server';
import { isGeminiEnabled } from '@/lib/server/ai';
import { isWebPushEnabled } from '@/lib/server/push';
import { isDistributedRateLimitEnabled } from '@/lib/server/rateLimit';
import { getStorageDriverLabel, loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const state = await loadState();
  return NextResponse.json({
    ok: true,
    service: 'civicpulse-web-api',
    storage: getStorageDriverLabel(),
    rate_limiter: isDistributedRateLimitEnabled() ? 'upstash-redis' : 'memory',
    gemini_vision_enabled: isGeminiEnabled(),
    web_push_enabled: isWebPushEnabled(),
    reports_count: state.reports.length,
    wards_count: state.wards.length,
    timestamp: new Date().toISOString(),
  });
}
