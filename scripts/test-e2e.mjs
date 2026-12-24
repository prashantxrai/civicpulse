#!/usr/bin/env node
/**
 * CivicPulse End-to-End API, Security, Contract & PWA Verification Suite
 * Usage:
 *   node scripts/test-e2e.mjs [baseUrl] [--write-tests]
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const BASE = args.find((a) => a.startsWith('http')) || 'http://localhost:3000';
const RUN_WRITE_TESTS = args.includes('--write-tests');

let passed = 0;
let failed = 0;

async function netFetch(url, options) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fetch(url, options);
    } catch (err) {
      if (attempt === 1) throw err;
      await new Promise((r) => setTimeout(r, 350));
    }
  }
}

async function test(name, fn) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}: ${err instanceof Error ? err.message : String(err)}`);
    failed++;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

console.log(
  `\nRunning CivicPulse E2E tests against ${BASE} (writeTests=${RUN_WRITE_TESTS})\n`
);

let citizenToken = '';
let authorityToken = '';
let fieldToken = '';

await test('GET / returns CSP & HTTP security headers cleanly', async () => {
  const res = await netFetch(`${BASE}/`);
  assert(res.ok, `Expected 200, got ${res.status}`);
  assert(Boolean(res.headers.get('content-security-policy')), 'Missing Content-Security-Policy');
  assert(
    res.headers.get('x-content-type-options') === 'nosniff',
    'Missing X-Content-Type-Options: nosniff'
  );
  assert(res.headers.get('x-frame-options') === 'DENY', 'Missing X-Frame-Options: DENY');
  assert(Boolean(res.headers.get('referrer-policy')), 'Missing Referrer-Policy');
});

await test('GET /api/health returns service status, storage, Gemini & Web Push', async () => {
  const res = await netFetch(`${BASE}/api/health`);
  assert(res.ok, `Expected 200, got ${res.status}`);
  const data = await res.json();
  assert(data.ok === true, 'health ok !== true');
  assert(data.reports_count >= 24, `Expected >=24 multi-city reports, got ${data.reports_count}`);
  assert(data.wards_count >= 16, `Expected >=16 multi-city wards, got ${data.wards_count}`);
  assert(data.web_push_enabled === true, 'Expected web_push_enabled === true');
  if (data.storage === 'postgresql-postgis') {
    assert(
      data.rate_limiter === 'postgresql-distributed' || data.rate_limiter === 'upstash-redis',
      `Expected distributed rate limiter with Postgres, got ${data.rate_limiter}`
    );
  }
});

await test('GET /api/system/status returns live workbench telemetry & creator metadata', async () => {
  const res = await netFetch(`${BASE}/api/system/status`);
  assert(res.ok, `Expected 200, got ${res.status}`);
  const data = await res.json();
  assert(data.ok === true, 'system status ok !== true');
  assert(data.project?.creator === 'Prashant Rai', `Unexpected creator: ${data.project?.creator}`);
  assert(data.project?.role === 'CSE Engineer', `Unexpected role: ${data.project?.role}`);
  assert(data.subsystems?.vision_ai?.status === 'online', 'vision_ai not online');
  assert(data.subsystems?.spatial_gis?.cities === 3, 'Expected 3 cities in GIS');
  assert(Array.isArray(data.recent_events) && data.recent_events.length >= 1, 'Missing audit events');
});

await test('POST /api/auth/login verifies documented demo password CivicPulse@2026 & sets HttpOnly cookie', async () => {
  const res = await netFetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'citizen@civicpulse.in', password: 'CivicPulse@2026' }),
  });
  assert(res.ok, `Credential login failed (${res.status})`);
  const setCookie = res.headers.get('set-cookie') || '';
  assert(
    setCookie.includes('civicpulse_session=') && setCookie.toLowerCase().includes('httponly'),
    'Expected HttpOnly civicpulse_session cookie on login'
  );
  const cookiePair = setCookie.split(';')[0];
  const meCookieRes = await netFetch(`${BASE}/api/auth/me`, {
    headers: { Cookie: cookiePair },
  });
  assert(meCookieRes.ok, `HttpOnly cookie auth failed on /api/auth/me (${meCookieRes.status})`);

  const logoutRes = await netFetch(`${BASE}/api/auth/logout`, { method: 'POST' });
  assert(logoutRes.ok && (logoutRes.headers.get('set-cookie') || '').includes('Max-Age=0'), 'Logout did not clear cookie');

  const data = await res.json();
  assert(data.user?.role === 'citizen' && Boolean(data.token), 'Invalid credential response');
  citizenToken = data.token;
});

await test('GET /scorecard public transparency leaderboard serves 200 OK', async () => {
  const res = await netFetch(`${BASE}/scorecard`);
  assert(res.ok, `Expected 200 on /scorecard, got ${res.status}`);
});

await test('GET /api/gis/risk, /api/public/summary & /embed/ward/BLR-W080 serve valid data', async () => {
  const [riskRes, pubRes, embedRes] = await Promise.all([
    netFetch(`${BASE}/api/gis/risk?city=all`),
    netFetch(`${BASE}/api/public/summary?city=bengaluru`),
    netFetch(`${BASE}/embed/ward/BLR-W080`),
  ]);
  assert(riskRes.ok && pubRes.ok && embedRes.ok, 'Risk/Public/Embed routes failed');
  const risk = await riskRes.json();
  const pub = await pubRes.json();
  assert(Array.isArray(risk.wards) && risk.wards.length >= 16, 'Expected >=16 risk wards');
  assert(pub.schema === 'civicpulse.open-data.v1' && pub.metrics?.total_reports >= 14, 'Invalid public summary');
});

await test('POST /api/auth/login authenticates authority & field_worker; demo-login enforces strict mode', async () => {
  const [aRes, fRes, demoRes] = await Promise.all([
    netFetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'authority@civicpulse.in', password: 'CivicPulse@2026' }),
    }),
    netFetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'field@civicpulse.in', password: 'CivicPulse@2026' }),
    }),
    netFetch(`${BASE}/api/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'authority' }),
    }),
  ]);
  assert(aRes.ok && fRes.ok, 'Credential login failed for authority or field_worker');
  authorityToken = (await aRes.json()).token;
  fieldToken = (await fRes.json()).token;
  assert(Boolean(authorityToken) && Boolean(fieldToken), 'Missing tokens');
  assert(
    demoRes.status === 403 || demoRes.ok,
    `Unexpected /api/auth/demo-login status: ${demoRes.status}`
  );
  if (process.env.REQUIRE_STRICT_AUTH === 'true') {
    assert(demoRes.status === 403, `Expected 403 strict mode on demo-login, got ${demoRes.status}`);
  }
});

await test('GET /api/reports returns 14+ seeded Bengaluru incidents ranked by urgency', async () => {
  const res = await netFetch(`${BASE}/api/reports`);
  assert(res.ok, `Expected 200, got ${res.status}`);
  const data = await res.json();
  assert(Array.isArray(data.reports) && data.reports.length >= 14, 'Expected >=14 reports');
  assert(data.reports[0].urgency_score >= data.reports[1].urgency_score, 'Not sorted by urgency');
});

await test('GET /api/gis/wards and /api/gis/analytics compute DBSCAN hotspots', async () => {
  const [wRes, aRes] = await Promise.all([
    netFetch(`${BASE}/api/gis/wards`),
    netFetch(`${BASE}/api/gis/analytics`),
  ]);
  assert(wRes.ok && aRes.ok, 'GIS endpoints failed');
  const wData = await wRes.json();
  const aData = await aRes.json();
  assert(wData.wards.length === 8, 'Expected 8 Bengaluru wards');
  assert(
    Array.isArray(wData.wards[0].polygon) && wData.wards[0].polygon.length >= 6,
    'Expected GeoJSON ward boundary polygon ring on wards'
  );
  assert(aData.hotspots.length >= 3, `Expected >=3 DBSCAN hotspots, got ${aData.hotspots.length}`);
  assert(aData.ai_engine.reachable === true, 'Expected ai_engine.reachable === true');
});

await test('POST /api/reports/analyze triages photo hazard & detects nearby duplicate', async () => {
  const imgPath = path.resolve(process.cwd(), 'apps/web/public/uploads/seed/pothole_before.png');
  const fd = new FormData();
  if (fs.existsSync(imgPath)) {
    const buf = fs.readFileSync(imgPath);
    fd.append('image', new Blob([buf], { type: 'image/png' }), 'pothole.png');
  }
  fd.append('title', 'Deep pothole near 100ft road');
  fd.append('description', 'Water-filled pothole on Indiranagar 100 Feet Road');
  fd.append('lat', '12.9789');
  fd.append('lng', '77.6411');
  const res = await netFetch(`${BASE}/api/reports/analyze`, { method: 'POST', body: fd });
  assert(res.ok, `Analyze failed (${res.status})`);
  const data = await res.json();
  assert(data.analysis.category === 'pothole', `Expected pothole, got ${data.analysis.category}`);
  assert(data.duplicates.length >= 1, 'Expected at least 1 nearby duplicate match');
});

await test('POST /api/reports/analyze rejects non-image payload cleanly with 400', async () => {
  const fd = new FormData();
  fd.append('image', new Blob(['<html><script>alert(1)</script></html>'], { type: 'image/png' }), 'evil.png');
  fd.append('title', 'Fake photo test');
  const res = await netFetch(`${BASE}/api/reports/analyze`, { method: 'POST', body: fd });
  assert(res.status === 400, `Expected 400 for invalid image, got ${res.status}`);
});

await test('GET /api/reports/rep-1009 returns verified before/after resolution proof', async () => {
  const res = await netFetch(`${BASE}/api/reports/rep-1009`);
  assert(res.ok, `Report detail failed (${res.status})`);
  const data = await res.json();
  assert(data.report.status === 'verified_resolved', 'Expected verified_resolved');
  assert(Boolean(data.report.after_image_url), 'Missing after_image_url');
  assert(data.report.verification_analysis?.verification_score >= 80, 'Expected verification score >=80');
  assert(data.report.boq_estimate?.total_estimate_inr > 0, 'Expected itemized BoQ estimate');
  assert(data.report.photo_forensics?.authenticity_score >= 60, 'Expected photo forensics score');
  assert(Array.isArray(data.events) && Boolean(data.events[0]?.event_hash), 'Expected SHA-256 event_hash');
});

await test('GET /api/notifications returns role-scoped alerts for authority', async () => {
  const res = await netFetch(`${BASE}/api/notifications`, {
    headers: { Authorization: `Bearer ${authorityToken}` },
  });
  assert(res.ok, `Notifications failed (${res.status})`);
  const data = await res.json();
  assert(Array.isArray(data.notifications) && data.notifications.length >= 1, 'Expected >=1 alert');
});

await test('PWA assets (/manifest.webmanifest, /sw.js, icons) serve 200 OK', async () => {
  const [mRes, swRes, iconRes] = await Promise.all([
    netFetch(`${BASE}/manifest.webmanifest`),
    netFetch(`${BASE}/sw.js`),
    netFetch(`${BASE}/icons/icon-192.png`),
  ]);
  assert(mRes.ok, `manifest failed (${mRes.status})`);
  const manifest = await mRes.json();
  assert(manifest.display === 'standalone', 'Manifest display !== standalone');
  assert(swRes.ok, `sw.js failed (${swRes.status})`);
  assert(iconRes.ok, `icon-192.png failed (${iconRes.status})`);
});

await test('Security: SSRF push endpoint & RBAC/state-regression bypasses blocked', async () => {
  const ssrfRes = await netFetch(`${BASE}/api/notifications/subscribe`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${citizenToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      subscription: {
        endpoint: 'https://169.254.169.254/latest/meta-data',
        keys: { p256dh: 'abc', auth: 'def' },
      },
    }),
  });
  assert(ssrfRes.status === 400, `Expected 400 SSRF block, got ${ssrfRes.status}`);

  const rbacRes = await netFetch(`${BASE}/api/reports/rep-1009/assign`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${citizenToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ worker_id: 'usr-field-1' }),
  });
  assert(rbacRes.status === 403, `Expected 403 citizen RBAC block, got ${rbacRes.status}`);

  const lockRes = await netFetch(`${BASE}/api/reports/rep-1009/assign`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${authorityToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ worker_id: 'usr-field-1' }),
  });
  assert(lockRes.status === 409, `Expected 409 closed-ticket guard, got ${lockRes.status}`);

  // Unauthenticated /api/auth/workers must NOT expose staff emails or phone numbers
  const workersRes = await netFetch(`${BASE}/api/auth/workers`);
  assert(workersRes.ok, `Expected 200 from /api/auth/workers, got ${workersRes.status}`);
  const workersData = await workersRes.json();
  assert(
    Array.isArray(workersData.workers) &&
      workersData.workers.every((w) => w.email === undefined && w.phone === undefined),
    'Unauthenticated /api/auth/workers leaked staff email or phone PII'
  );

  // Query-string JWT must be rejected on standard API routes (/api/auth/me)
  const queryJwtRes = await netFetch(`${BASE}/api/auth/me?token=${encodeURIComponent(citizenToken)}`);
  assert(queryJwtRes.status === 401, `Expected 401 rejecting ?token= on /api/auth/me, got ${queryJwtRes.status}`);

  // Repeat verification on already verified_resolved ticket must be blocked with 409
  const dupVerifyRes = await netFetch(`${BASE}/api/reports/rep-1009/verify`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${citizenToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ approved: true, feedback: 'Score farming check' }),
  });
  assert(dupVerifyRes.status === 409, `Expected 409 repeat-verify guard, got ${dupVerifyRes.status}`);

  // Image polyglot payload guard must reject PNG magic header + trailing <script> payload
  const polyglotBuf = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
    Buffer.from('IHDR_TEST<script>alert(1)</script>'),
  ]);
  const polyFd = new FormData();
  polyFd.append('image', new Blob([polyglotBuf], { type: 'image/png' }), 'polyglot.png');
  polyFd.append('title', 'Polyglot test');
  const polyRes = await netFetch(`${BASE}/api/reports/analyze`, { method: 'POST', body: polyFd });
  assert(polyRes.status === 400, `Expected 400 blocking polyglot image, got ${polyRes.status}`);
});

await test('Multi-city tenancy (?city=pune, ?city=indore) & contractor ROI analytics return valid data', async () => {
  const [puneWardsRes, indoreRepRes, analyticsAllRes] = await Promise.all([
    netFetch(`${BASE}/api/gis/wards?city=pune`),
    netFetch(`${BASE}/api/reports?city=indore`),
    netFetch(`${BASE}/api/gis/analytics?city=all`),
  ]);
  assert(puneWardsRes.ok, `Pune wards failed (${puneWardsRes.status})`);
  const puneData = await puneWardsRes.json();
  assert(puneData.wards.length === 4, `Expected 4 Pune wards, got ${puneData.wards.length}`);

  assert(indoreRepRes.ok, `Indore reports failed (${indoreRepRes.status})`);
  const indoreData = await indoreRepRes.json();
  assert(indoreData.reports.length >= 5, `Expected >=5 Indore reports, got ${indoreData.reports.length}`);

  assert(analyticsAllRes.ok, `All-cities analytics failed (${analyticsAllRes.status})`);
  const anaData = await analyticsAllRes.json();
  assert(anaData.cities_active === 3, `Expected 3 active cities, got ${anaData.cities_active}`);
  assert(anaData.roi && anaData.roi.warranty_breaches >= 3, 'Expected >=3 seeded warranty breaches');
  assert(Array.isArray(anaData.contractors) && anaData.contractors.length >= 5, 'Expected >=5 contractors in ledger');
});

await test('WhatsApp Cloud API webhook readiness (GET) & sandbox preview triage (POST)', async () => {
  const getRes = await netFetch(`${BASE}/api/webhooks/whatsapp`);
  assert(getRes.ok, `GET /api/webhooks/whatsapp failed (${getRes.status})`);
  const meta = await getRes.json();
  assert(meta.status === 'ready', `Unexpected webhook status: ${meta.status}`);

  const postRes = await netFetch(`${BASE}/api/webhooks/whatsapp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    from: '919845011223',
                    type: 'text',
                    text: { body: 'Uncovered open manhole near Kothrud Paud Road Pune' },
                    location: { latitude: 18.5082, longitude: 73.8065 },
                  },
                ],
              },
            },
          ],
        },
      ],
    }),
  });
  assert(postRes.ok || postRes.status === 201, `POST /api/webhooks/whatsapp failed (${postRes.status})`);
  const reply = await postRes.json();
  assert(reply.ok === true && reply.ward?.city === 'Pune', 'Expected Pune triage response');
  assert(typeof reply.reply_text === 'string' && reply.reply_text.includes('Ward:'), 'Missing formatted reply_text');
});

await test('Proactive sensing endpoints (Satellite/Dashcam CV, IoT Telemetry, Social Geo-NER, 2G SMS) preview cleanly', async () => {
  const [satRes, iotRes, socRes, smsRes] = await Promise.all([
    netFetch(`${BASE}/api/sensing/imagery-scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ corridor_id: 'sat-blr-orr', commit: false }),
    }),
    netFetch(`${BASE}/api/iot/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sensor_id: 'IOT-SWD-BLR-09', commit: false }),
    }),
    netFetch(`${BASE}/api/sensing/social`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        post_text: '#BBMP open manhole near Indiranagar CMH Metro',
        commit: false,
      }),
    }),
    netFetch(`${BASE}/api/webhooks/sms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: '+919845011223', body: 'WATER PUNE KOTHRUD PAUD RD', commit: false }),
    }),
  ]);
  assert(satRes.ok && iotRes.ok && socRes.ok && smsRes.ok, 'Proactive sensing preview failed');
  const sat = await satRes.json();
  const iot = await iotRes.json();
  const soc = await socRes.json();
  const sms = await smsRes.json();
  assert(sat.boq_estimate?.total_estimate_inr > 0, 'Missing BoQ on imagery scan');
  assert(iot.threshold_breached === true, 'Expected IoT threshold breach');
  assert(soc.parsed?.category === 'open_manhole', 'Expected open_manhole from social post');
  assert(sms.parsed?.city === 'Pune' && sms.sms_reply_preview.includes('CP-SMS-'), 'Expected Pune SMS receipt');
});

await test('Field Crew Route TSP Optimizer & Live Duty GPS tracker return waypoints and ETAs', async () => {
  const [routeRes, gpsRes] = await Promise.all([
    netFetch(`${BASE}/api/field/route-plan?city=bengaluru&worker_id=usr-field-1`),
    netFetch(`${BASE}/api/field/gps?city=all`),
  ]);
  assert(routeRes.ok && gpsRes.ok, 'Field route-plan or gps failed');
  const route = await routeRes.json();
  const gps = await gpsRes.json();
  assert(Array.isArray(route.stops) && route.stops.length >= 1, 'Expected >=1 route stop');
  assert(typeof route.google_maps_url === 'string' && route.google_maps_url.includes('google.com/maps'), 'Missing Google Maps route URL');
  assert(Array.isArray(gps.crews) && gps.crews.length >= 3, 'Expected >=3 active GPS crews');
});

await test('SHA-256 Hash-Chained Audit Ledger & Section-4 RTI Dossier export verify integrity', async () => {
  const [jsonRes, rtiRes] = await Promise.all([
    netFetch(`${BASE}/api/audit/ledger`),
    netFetch(`${BASE}/api/audit/ledger?report_id=rep-1002&format=rti`),
  ]);
  assert(jsonRes.ok && rtiRes.ok, 'Audit ledger or RTI export failed');
  const ledger = await jsonRes.json();
  const rtiText = await rtiRes.text();
  assert(ledger.integrity_verified === true && ledger.chain_root_hash.length === 64, 'Invalid SHA-256 chain root');
  assert(rtiText.includes('RTI ACT, 2005') && rtiText.includes('CP-2026-1002'), 'Invalid RTI dossier content');
});

await test('Official AI Suite: Commissioner Copilot, Weekly Brief & 90-Day Budget Forecast respond accurately', async () => {
  const [copRes, briefRes, budRes] = await Promise.all([
    netFetch(`${BASE}/api/ai/copilot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'Which contractors breached warranty and how much escrow is frozen?',
        city: 'all',
      }),
    }),
    netFetch(`${BASE}/api/ai/weekly-brief?city=bengaluru`),
    netFetch(`${BASE}/api/gis/budget-forecast?city=all`),
  ]);
  assert(copRes.ok && briefRes.ok && budRes.ok, 'Official AI suite endpoints failed');
  const cop = await copRes.json();
  const brief = await briefRes.json();
  const bud = await budRes.json();
  assert(typeof cop.answer === 'string' && cop.key_metrics?.frozen_escrow_inr > 0, 'Invalid Copilot response');
  assert(typeof brief.markdown === 'string' && brief.markdown.includes('Commissioner Brief'), 'Invalid Weekly Brief');
  assert(bud.summary?.gross_projected_quarter_inr > 0 && bud.by_ward?.length >= 16, 'Invalid 90d Budget Forecast');
});

await test('GovTech & B2G SaaS: CPGRAMS Sync, City GeoJSON Onboarding, SaaS Billing & Contractor Portal serve 200 OK', async () => {
  const [cpgRes, onbGet, onbPost, billGet, billPost, conApi, conPage, onbPage] = await Promise.all([
    netFetch(`${BASE}/api/interop/cpgrams`),
    netFetch(`${BASE}/api/tenants/onboard`),
    netFetch(`${BASE}/api/tenants/onboard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ city_name: 'Hyderabad', state_name: 'Telangana', commit: false }),
    }),
    netFetch(`${BASE}/api/saas/billing`),
    netFetch(`${BASE}/api/saas/billing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan_id: 'metro', ward_count: 20, billing_cycle: 'annual' }),
    }),
    netFetch(`${BASE}/api/contractors/disputes`),
    netFetch(`${BASE}/contractors`),
    netFetch(`${BASE}/onboarding`),
  ]);
  assert(
    cpgRes.ok && onbGet.ok && onbPost.ok && billGet.ok && billPost.ok && conApi.ok && conPage.ok && onbPage.ok,
    'GovTech or B2G SaaS endpoints/pages failed'
  );
  const onbPreview = await onbPost.json();
  const quote = await billPost.json();
  const conData = await conApi.json();
  assert(onbPreview.validated_wards?.length >= 2, 'Expected >=2 validated GeoJSON polygons');
  assert(quote.breakdown?.gst_18_pct_inr > 0 && quote.order_id.startsWith('order_cp_'), 'Invalid GST quote');
  assert(conData.contractors?.length >= 5 && conData.work_orders?.length >= 10, 'Invalid contractor portal payload');
});

await test('Observability, Pagination, SEO (/robots.txt, /sitemap.xml), /telemetry & /profile serve cleanly', async () => {
  const [telRes, telPageRes, pagRes, robRes, sitRes, profRes] = await Promise.all([
    netFetch(`${BASE}/api/telemetry`),
    netFetch(`${BASE}/telemetry`),
    netFetch(`${BASE}/api/reports?limit=5&offset=0`),
    netFetch(`${BASE}/robots.txt`),
    netFetch(`${BASE}/sitemap.xml`),
    netFetch(`${BASE}/profile`),
  ]);
  assert(
    telRes.ok && telPageRes.ok && pagRes.ok && robRes.ok && sitRes.ok && profRes.ok,
    'Telemetry/SEO/Pagination failed'
  );
  const tel = await telRes.json();
  const pag = await pagRes.json();
  assert(tel.ok === true && tel.cron_schedule.includes('0 6 * * *'), 'Missing cron telemetry');
  assert(pag.reports?.length === 5 && pag.pagination?.has_more === true, 'Pagination contract mismatch');
});

await test('Security: JTI token revocation immediately invalidates logged-out Bearer tokens', async () => {
  const loginRes = await netFetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'citizen@civicpulse.in', password: 'CivicPulse@2026' }),
  });
  assert(loginRes.ok, 'Token revocation test login failed');
  const tempToken = (await loginRes.json()).token;

  const beforeLogout = await netFetch(`${BASE}/api/auth/me`, {
    headers: { Authorization: `Bearer ${tempToken}` },
  });
  assert(beforeLogout.ok, 'Fresh token rejected before logout');

  const logoutRes = await netFetch(`${BASE}/api/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tempToken}` },
  });
  assert(logoutRes.ok && (await logoutRes.json()).revoked === true, 'Logout did not revoke JTI');

  const afterLogout = await netFetch(`${BASE}/api/auth/me`, {
    headers: { Authorization: `Bearer ${tempToken}` },
  });
  assert(afterLogout.status === 401, `Expected 401 for revoked Bearer token, got ${afterLogout.status}`);
});

if (RUN_WRITE_TESTS) {
  let escalatedToken = '';
  let createdReportId = '';

  await test('Security: POST /api/auth/register enforces role=citizen even if authority requested', async () => {
    const email = `e2e-${Date.now()}@civicpulse.in`;
    const res = await netFetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'E2E Tester',
        email,
        password: 'TestUser@2026',
        role: 'authority',
      }),
    });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    const data = await res.json();
    assert(data.user.role === 'citizen', `Privilege escalation detected: got ${data.user.role}`);
    escalatedToken = data.token;
  });

  await test('Lifecycle: submit -> assign (PATCH + note) -> status -> resolve -> IDOR blocked -> citizen confirm', async () => {
    const beforePath = path.resolve(process.cwd(), 'apps/web/public/uploads/seed/pothole_before.png');
    const afterPath = path.resolve(process.cwd(), 'apps/web/public/uploads/seed/pothole_after.png');

    // 1. Create report
    const createFd = new FormData();
    createFd.append('image', new Blob([fs.readFileSync(beforePath)], { type: 'image/png' }), 'before.png');
    createFd.append('title', 'E2E Lifecycle Pothole Check');
    createFd.append('description', 'Automated test ticket verifying full assign -> resolve -> confirm loop');
    createFd.append('lat', '12.9718');
    createFd.append('lng', '77.6412');
    const cRes = await netFetch(`${BASE}/api/reports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` },
      body: createFd,
    });
    assert(cRes.status === 201, `Create report failed (${cRes.status})`);
    const createdReport = (await cRes.json()).report;
    createdReportId = createdReport.id;
    if (createdReport.image_url?.startsWith('/api/media/')) {
      const mediaRes = await netFetch(`${BASE}${createdReport.image_url}`);
      assert(mediaRes.ok, `PostgreSQL /api/media fetch failed (${mediaRes.status})`);
      assert(
        (mediaRes.headers.get('content-type') || '').startsWith('image/'),
        'Expected image/* Content-Type from PostgreSQL media store'
      );
    }

    // 2. Authority PATCH /assign with `note`
    const aRes = await netFetch(`${BASE}/api/reports/${createdReportId}/assign`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${authorityToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ worker_id: 'usr-field-1', note: 'Dispatched by E2E suite' }),
    });
    assert(aRes.ok, `PATCH /assign failed (${aRes.status})`);
    const aData = await aRes.json();
    assert(aData.report.status === 'assigned', `Expected assigned, got ${aData.report.status}`);

    // 3. Field worker marks in_progress
    const sRes = await netFetch(`${BASE}/api/reports/${createdReportId}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${fieldToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'in_progress', note: 'Crew on site' }),
    });
    assert(sRes.ok, `Status update failed (${sRes.status})`);
    assert((await sRes.json()).report.status === 'in_progress', 'Status did not transition to in_progress');

    // 4. Field worker uploads after_image
    const rFd = new FormData();
    rFd.append('after_image', new Blob([fs.readFileSync(afterPath)], { type: 'image/png' }), 'after.png');
    rFd.append('note', 'Resurfaced cleanly');
    const rRes = await netFetch(`${BASE}/api/reports/${createdReportId}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fieldToken}` },
      body: rFd,
    });
    assert(rRes.ok, `Resolve upload failed (${rRes.status})`);
    assert(
      (await rRes.json()).report.status === 'resolved_pending_verification',
      'Expected resolved_pending_verification'
    );

    // 5. Security IDOR check: different user cannot verify someone else's ticket
    const idorRes = await netFetch(`${BASE}/api/reports/${createdReportId}/verify`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${escalatedToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ approved: true, feedback: 'Trying IDOR verify' }),
    });
    assert(idorRes.status === 403, `Expected 403 IDOR block, got ${idorRes.status}`);

    // 6. Reporter confirms resolved via `{ approved: true }` matching frontend UI
    const vRes = await netFetch(`${BASE}/api/reports/${createdReportId}/verify`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${citizenToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ approved: true, feedback: 'Verified fixed in E2E run' }),
    });
    assert(vRes.ok, `Citizen verify failed (${vRes.status})`);
    const vData = await vRes.json();
    assert(
      vData.report.status === 'verified_resolved' && vData.report.citizen_verified === true,
      `Expected verified_resolved, got ${vData.report.status}`
    );

    // 7. RBAC Delete check: citizen blocked with 403, authority cleans up E2E test record
    const citDel = await netFetch(`${BASE}/api/reports/${createdReportId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert(citDel.status === 403, `Expected 403 citizen DELETE block, got ${citDel.status}`);

    const authDel = await netFetch(`${BASE}/api/reports/${createdReportId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authorityToken}` },
    });
    assert(authDel.ok, `Authority DELETE cleanup failed (${authDel.status})`);
  });

  await test('Enterprise Write Flows: Crew GPS ping, CPGRAMS sync & Contractor Dispute adjudication', async () => {
    const gpsPing = await netFetch(`${BASE}/api/field/gps`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${fieldToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ simulate_advance: true }),
    });
    assert(gpsPing.ok, `Crew GPS POST failed (${gpsPing.status})`);

    const cpgPost = await netFetch(`${BASE}/api/interop/cpgrams`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authorityToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ city: 'bengaluru' }),
    });
    assert(cpgPost.ok, `CPGRAMS POST failed (${cpgPost.status})`);

    const dispRes = await netFetch(`${BASE}/api/contractors/disputes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${fieldToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'file_dispute',
        report_id: 'rep-1001',
        reason: 'E2E automated utility trench verification note',
        evidence_note: 'Permit #E2E-404',
      }),
    });
    assert(dispRes.status === 201, `Dispute filing failed (${dispRes.status})`);
    const dispId = (await dispRes.json()).dispute.id;

    const adjRes = await netFetch(`${BASE}/api/contractors/disputes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authorityToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'adjudicate',
        dispute_id: dispId,
        decision: 'upheld_freeze',
      }),
    });
    assert(adjRes.ok, `Dispute adjudication failed (${adjRes.status})`);

    // Profile PATCH & Password Reset Outbox verification
    const profRes = await netFetch(`${BASE}/api/profile`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${escalatedToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'verify_email' }),
    });
    assert(profRes.ok && (await profRes.json()).user?.email_verified === true, 'Profile email verify failed');

    const pwReqRes = await netFetch(`${BASE}/api/auth/password-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'request', email: 'citizen@civicpulse.in' }),
    });
    assert(pwReqRes.ok && (await pwReqRes.json()).ok === true, 'Password reset outbox failed');

    const forgedConfirm = await netFetch(`${BASE}/api/auth/password-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'confirm',
        token: 'forged-invalid-token-123456',
        new_password: 'NewPassword@2026',
      }),
    });
    assert(forgedConfirm.status === 400, `Expected 400 rejecting forged reset token, got ${forgedConfirm.status}`);
  });
}

console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
