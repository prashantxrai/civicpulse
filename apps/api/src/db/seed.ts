import crypto from 'node:crypto';
import { config } from '../config.js';
import { hashPassword } from '../middleware/auth.js';
import { getDb } from './index.js';
import { ensureSeedImages } from './seedImages.js';

function syntheticEmbedding(seedIndex: number): number[] {
  const vec: number[] = [];
  let norm = 0;
  for (let i = 0; i < 64; i++) {
    const val = Math.sin((seedIndex + 1) * 1.7 + i * 0.43) * 0.5 + Math.cos(i * 0.21 + seedIndex) * 0.35;
    vec.push(val);
    norm += val * val;
  }
  const len = Math.sqrt(norm) || 1;
  return vec.map((v) => Number((v / len).toFixed(6)));
}

export function seedDatabaseIfEmpty(force = false): void {
  const db = getDb();
  const images = ensureSeedImages(config.uploadsDir);

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM wards').get() as { cnt: number };
  if (countRow.cnt > 0 && !force) return;

  if (force) {
    db.exec('DELETE FROM report_upvotes; DELETE FROM notifications; DELETE FROM report_events; DELETE FROM reports; DELETE FROM users; DELETE FROM wards;');
  }

  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
  const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3600 * 1000).toISOString();

  // 1) Bengaluru Municipal Wards (Real GPS Coordinates)
  const wards = [
    { id: 'ward-080', code: 'W-080', name: 'Indiranagar', zone: 'East Zone', head: 'Meenakshi Iyer, BBMP', lat: 12.9784, lng: 77.6408, pop: 62400 },
    { id: 'ward-151', code: 'W-151', name: 'Koramangala', zone: 'South Zone', head: 'Raghavendra Shetty', lat: 12.9352, lng: 77.6245, pop: 74200 },
    { id: 'ward-084', code: 'W-084', name: 'Whitefield', zone: 'Mahadevapura', head: 'Srinivas Murthy', lat: 12.9698, lng: 77.7499, pop: 89100 },
    { id: 'ward-153', code: 'W-153', name: 'Jayanagar', zone: 'South Zone', head: 'Lakshmi Narayanan', lat: 12.9250, lng: 77.5938, pop: 58300 },
    { id: 'ward-045', code: 'W-045', name: 'Malleshwaram', zone: 'West Zone', head: 'Pradeep Deshpande', lat: 13.0031, lng: 77.5643, pop: 51900 },
    { id: 'ward-174', code: 'W-174', name: 'HSR Layout', zone: 'Bommanahalli', head: 'Deepak Hegde', lat: 12.9116, lng: 77.6474, pop: 79600 },
    { id: 'ward-111', code: 'W-111', name: 'MG Road & Shanthala Nagar', zone: 'Central Zone', head: 'Anitha Krishnamurthy', lat: 12.9756, lng: 77.6066, pop: 44800 },
    { id: 'ward-021', code: 'W-021', name: 'Hebbal', zone: 'Yelahanka', head: 'Naveen Kumar', lat: 13.0358, lng: 77.5970, pop: 67500 },
  ];

  const insertWard = db.prepare(`
    INSERT OR IGNORE INTO wards (id, code, name, zone, city, department_head, center_lat, center_lng, radius_meters, population, created_at)
    VALUES (?, ?, ?, ?, 'Bengaluru', ?, ?, ?, 1800, ?, ?)
  `);
  for (const w of wards) {
    insertWard.run(w.id, w.code, w.name, w.zone, w.head, w.lat, w.lng, w.pop, hoursAgo(240));
  }

  // 2) Users across Citizen, Municipal Authority, and Field Workers
  const defaultPass = hashPassword('civicpulse123');
  const users = [
    { id: 'usr-citizen-1', name: 'Ananya Rao', email: 'citizen@civicpulse.in', role: 'citizen', phone: '+91 98450 11223', dept: null, ward: 'ward-080', score: 340 },
    { id: 'usr-citizen-2', name: 'Rohan Mehta', email: 'rohan@civicpulse.in', role: 'citizen', phone: '+91 98801 44556', dept: null, ward: 'ward-151', score: 215 },
    { id: 'usr-authority-1', name: 'Rajesh Kulkarni, IAS', email: 'authority@civicpulse.in', role: 'authority', phone: '+91 80 2266 0000', dept: 'Municipal Command Center', ward: 'ward-111', score: 0 },
    { id: 'usr-worker-1', name: 'Vikram Gowda', email: 'worker@civicpulse.in', role: 'field_worker', phone: '+91 97402 88991', dept: 'Roads & Traffic Infrastructure', ward: 'ward-080', score: 0 },
    { id: 'usr-worker-2', name: 'Kavitha Devi', email: 'kavitha@civicpulse.in', role: 'field_worker', phone: '+91 97402 77321', dept: 'Solid Waste Management', ward: 'ward-151', score: 0 },
    { id: 'usr-worker-3', name: 'Suresh Nair', email: 'suresh@civicpulse.in', role: 'field_worker', phone: '+91 97402 66412', dept: 'Water Supply & Utilities', ward: 'ward-174', score: 0 },
  ];

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, name, email, password_hash, role, phone, department, ward_id, civic_score, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const u of users) {
    insertUser.run(u.id, u.name, u.email, defaultPass, u.role, u.phone, u.dept, u.ward, u.score, hoursAgo(200));
  }

  // 3) Realistic Civic Reports positioned to form live GIS Hotspots in Indiranagar, Koramangala, HSR & Whitefield
  const seededReports = [
    {
      id: 'rep-1001',
      ticket: 'CP-2026-1001',
      title: 'Deep water-filled pothole near 100 Feet Road signal',
      desc: 'Large 2-foot wide pothole right before the Indiranagar 100ft Road pedestrian crossing. Two-wheelers are swerving dangerously during peak traffic.',
      cat: 'pothole',
      sev: 'critical',
      urgency: 91.5,
      urgent: 1,
      status: 'assigned',
      dept: 'Roads & Traffic Infrastructure',
      ward: 'ward-080',
      addr: '100 Feet Road, HAL 2nd Stage, Indiranagar',
      lat: 12.9788,
      lng: 77.6409,
      img: images.pothole_before,
      afterImg: null,
      reporter: 'usr-citizen-1',
      worker: 'usr-worker-1',
      upvotes: 19,
      createdH: 5,
      slaH: 7,
    },
    {
      id: 'rep-1002',
      ticket: 'CP-2026-1002',
      title: 'Open uncovered manhole outside CMH Metro Gate B',
      desc: 'Cast-iron manhole cover shattered by heavy truck overnight. Immediate fall hazard for pedestrians and school children walking to the metro.',
      cat: 'open_manhole',
      sev: 'critical',
      urgency: 96.4,
      urgent: 1,
      status: 'in_progress',
      dept: 'Stormwater & Underground Drainage',
      ward: 'ward-080',
      addr: 'CMH Road, Indiranagar Metro Gate B',
      lat: 12.9781,
      lng: 77.6384,
      img: images.manhole_before,
      afterImg: null,
      reporter: 'usr-citizen-1',
      worker: 'usr-worker-1',
      upvotes: 27,
      createdH: 3,
      slaH: 3,
    },
    {
      id: 'rep-1003',
      ticket: 'CP-2026-1003',
      title: 'Broken footpath slab & exposed storm drain grating',
      desc: 'Three concrete slabs along 12th Main Indiranagar footpath have collapsed into the side drain.',
      cat: 'damaged_infrastructure',
      sev: 'high',
      urgency: 74.0,
      urgent: 0,
      status: 'triaged',
      dept: 'Public Works & Civil Engineering',
      ward: 'ward-080',
      addr: '12th Main Road, Indiranagar',
      lat: 12.9762,
      lng: 77.6418,
      img: images.infra_before,
      afterImg: null,
      reporter: 'usr-citizen-2',
      worker: null,
      upvotes: 11,
      createdH: 10,
      slaH: 14,
    },
    {
      id: 'rep-1004',
      ticket: 'CP-2026-1004',
      title: 'Overflowing garbage dump blocking 80 Feet Road corner',
      desc: 'Municipal compactor missed collection for 3 days. Mixed plastic and wet waste spilling onto the carriageway with severe foul odor.',
      cat: 'garbage_dump',
      sev: 'high',
      urgency: 79.2,
      urgent: 0,
      status: 'assigned',
      dept: 'Solid Waste Management',
      ward: 'ward-151',
      addr: '80 Feet Road, 4th Block Koramangala',
      lat: 12.9356,
      lng: 77.6248,
      img: images.garbage_before,
      afterImg: null,
      reporter: 'usr-citizen-2',
      worker: 'usr-worker-2',
      upvotes: 15,
      createdH: 8,
      slaH: 16,
    },
    {
      id: 'rep-1005',
      ticket: 'CP-2026-1005',
      title: 'Illegal construction debris dumped near Sony Signal',
      desc: 'Two tipper loads of concrete rubble and rebar dumped illegally on the service lane late last night.',
      cat: 'illegal_dumping',
      sev: 'medium',
      urgency: 61.5,
      urgent: 0,
      status: 'reported',
      dept: 'Solid Waste Enforcement',
      ward: 'ward-151',
      addr: 'Inner Ring Road, Koramangala 6th Block',
      lat: 12.9371,
      lng: 77.6269,
      img: images.dumping_before,
      afterImg: null,
      reporter: 'usr-citizen-1',
      worker: null,
      upvotes: 8,
      createdH: 14,
      slaH: 34,
    },
    {
      id: 'rep-1006',
      ticket: 'CP-2026-1006',
      title: 'Stormwater drain choked causing knee-deep waterlogging',
      desc: 'Silt and plastic bags blocking the stormwater inlet near Koramangala BDA Complex; rain water backs up across both lanes.',
      cat: 'drainage_blockage',
      sev: 'high',
      urgency: 82.0,
      urgent: 1,
      status: 'triaged',
      dept: 'Stormwater & Underground Drainage',
      ward: 'ward-151',
      addr: '3rd Block, Near BDA Complex, Koramangala',
      lat: 12.9334,
      lng: 77.6231,
      img: images.drainage_before,
      afterImg: null,
      reporter: 'usr-citizen-2',
      worker: null,
      upvotes: 14,
      createdH: 6,
      slaH: 12,
    },
    {
      id: 'rep-1007',
      ticket: 'CP-2026-1007',
      title: 'Pressurized drinking water pipeline burst on 27th Main',
      desc: 'Clean drinking water gushing continuously from underground joint for over 4 hours, eroding the road edge.',
      cat: 'water_leakage',
      sev: 'critical',
      urgency: 88.5,
      urgent: 1,
      status: 'in_progress',
      dept: 'Water Supply & Utilities',
      ward: 'ward-174',
      addr: '27th Main Road, Sector 1, HSR Layout',
      lat: 12.9121,
      lng: 77.6480,
      img: images.water_before,
      afterImg: null,
      reporter: 'usr-citizen-1',
      worker: 'usr-worker-3',
      upvotes: 22,
      createdH: 4,
      slaH: 6,
    },
    {
      id: 'rep-1008',
      ticket: 'CP-2026-1008',
      title: 'Five consecutive LED streetlights dead on 19th Main',
      desc: 'Entire 250m residential stretch near HSR BDA Park is pitch black after 6:30 PM creating safety issues for commuters.',
      cat: 'broken_streetlight',
      sev: 'high',
      urgency: 71.0,
      urgent: 0,
      status: 'assigned',
      dept: 'Electrical & Street Lighting',
      ward: 'ward-174',
      addr: '19th Main Road, Sector 2, HSR Layout',
      lat: 12.9102,
      lng: 77.6459,
      img: images.streetlight_before,
      afterImg: null,
      reporter: 'usr-citizen-2',
      worker: 'usr-worker-1',
      upvotes: 12,
      createdH: 18,
      slaH: 20,
    },
    {
      id: 'rep-1009',
      ticket: 'CP-2026-1009',
      title: 'Pothole repaired near Jayanagar 4th Block Complex',
      desc: 'Multiple craters along the bus bay lane outside Jayanagar Shopping Complex causing bus axle jolts.',
      cat: 'pothole',
      sev: 'high',
      urgency: 76.0,
      urgent: 0,
      status: 'resolved_pending_verification',
      dept: 'Roads & Traffic Infrastructure',
      ward: 'ward-153',
      addr: '11th Main, 4th Block Jayanagar',
      lat: 12.9255,
      lng: 77.5934,
      img: images.pothole_before,
      afterImg: images.pothole_after,
      reporter: 'usr-citizen-1',
      worker: 'usr-worker-1',
      upvotes: 17,
      createdH: 30,
      slaH: 4,
      verification: {
        engine: 'civicpulse-verifier-v1',
        likely_resolved: true,
        verification_score: 89.4,
        visual_change_pct: 64.2,
        possible_duplicate_upload: false,
        verdict: 'Fresh asphalt resurfacing confirmed — ready for citizen sign-off.',
        checks: [
          'Central surface depression / dark cavity reduced in after-photo.',
          'Before/after embedding shift: 64.2% scene change.',
        ],
      },
    },
    {
      id: 'rep-1010',
      ticket: 'CP-2026-1010',
      title: 'Garbage blackspot cleared & twin bins installed',
      desc: 'Chronic garbage pile near Malleshwaram 8th Cross flower market cleared and sanitized.',
      cat: 'garbage_dump',
      sev: 'medium',
      urgency: 64.0,
      urgent: 0,
      status: 'verified_resolved',
      dept: 'Solid Waste Management',
      ward: 'ward-045',
      addr: '8th Cross, Sampige Road, Malleshwaram',
      lat: 13.0034,
      lng: 77.5648,
      img: images.garbage_before,
      afterImg: images.garbage_after,
      reporter: 'usr-citizen-1',
      worker: 'usr-worker-2',
      upvotes: 24,
      createdH: 52,
      slaH: -12,
      verified: 1,
      feedback: 'Spotless cleanup! New green municipal bin is in place and odor is completely gone.',
      verification: {
        engine: 'civicpulse-verifier-v1',
        likely_resolved: true,
        verification_score: 92.8,
        visual_change_pct: 71.5,
        possible_duplicate_upload: false,
        verdict: 'Waste clutter removed and verified by citizen reporter.',
        checks: [
          'Multi-color waste clutter entropy decreased across the frame.',
          'Citizen confirmed resolution on-site.',
        ],
      },
    },
    {
      id: 'rep-1011',
      ticket: 'CP-2026-1011',
      title: 'Streetlight pole restored on Church Street junction',
      desc: 'Non-functional LED luminaire replaced and timer relay fixed.',
      cat: 'broken_streetlight',
      sev: 'medium',
      urgency: 59.0,
      urgent: 0,
      status: 'verified_resolved',
      dept: 'Electrical & Street Lighting',
      ward: 'ward-111',
      addr: 'Church Street / MG Road Junction',
      lat: 12.9752,
      lng: 77.6061,
      img: images.streetlight_before,
      afterImg: images.streetlight_after,
      reporter: 'usr-citizen-2',
      worker: 'usr-worker-1',
      upvotes: 9,
      createdH: 60,
      slaH: -20,
      verified: 1,
      feedback: 'Bright LED lighting restored the same evening.',
      verification: {
        engine: 'civicpulse-verifier-v1',
        likely_resolved: true,
        verification_score: 94.1,
        visual_change_pct: 68.0,
        possible_duplicate_upload: false,
        verdict: 'Ambient illumination recovery verified.',
        checks: ['Ambient illumination increased significantly in after-photo.'],
      },
    },
    {
      id: 'rep-1012',
      ticket: 'CP-2026-1012',
      title: 'Severe carriageway craters on ITPL Main Road',
      desc: 'Series of deep potholes near Hope Farm junction causing 2km traffic bottleneck for tech park commuters.',
      cat: 'pothole',
      sev: 'critical',
      urgency: 87.0,
      urgent: 1,
      status: 'reported',
      dept: 'Roads & Traffic Infrastructure',
      ward: 'ward-084',
      addr: 'ITPL Main Road, Hope Farm Junction, Whitefield',
      lat: 12.9704,
      lng: 77.7505,
      img: images.pothole_before,
      afterImg: null,
      reporter: 'usr-citizen-2',
      worker: null,
      upvotes: 31,
      createdH: 7,
      slaH: 11,
    },
    {
      id: 'rep-1013',
      ticket: 'CP-2026-1013',
      title: 'Water valve seepage flooding Whitefield bus stop',
      desc: 'Underground BWSSB sluice valve leaking steadily across the pedestrian shelter.',
      cat: 'water_leakage',
      sev: 'high',
      urgency: 77.5,
      urgent: 0,
      status: 'triaged',
      dept: 'Water Supply & Utilities',
      ward: 'ward-084',
      addr: 'Whitefield Main Road, Opposite Forum Value Mall',
      lat: 12.9682,
      lng: 77.7484,
      img: images.water_before,
      afterImg: null,
      reporter: 'usr-citizen-1',
      worker: null,
      upvotes: 10,
      createdH: 12,
      slaH: 12,
    },
    {
      id: 'rep-1014',
      ticket: 'CP-2026-1014',
      title: 'Manhole cover replaced on Hebbal Ring Road',
      desc: 'Heavy-duty SFRC cover installed by stormwater crew; pending citizen visual verification.',
      cat: 'open_manhole',
      sev: 'critical',
      urgency: 93.0,
      urgent: 1,
      status: 'resolved_pending_verification',
      dept: 'Stormwater & Underground Drainage',
      ward: 'ward-021',
      addr: 'Outer Ring Road Service Lane, Hebbal',
      lat: 13.0355,
      lng: 77.5968,
      img: images.manhole_before,
      afterImg: images.manhole_after,
      reporter: 'usr-citizen-1',
      worker: 'usr-worker-3',
      upvotes: 16,
      createdH: 16,
      slaH: 2,
      verification: {
        engine: 'civicpulse-verifier-v1',
        likely_resolved: true,
        verification_score: 91.2,
        visual_change_pct: 58.9,
        possible_duplicate_upload: false,
        verdict: 'Manhole cover restoration detected — awaiting citizen confirmation.',
        checks: ['Central surface depression / dark cavity reduced in after-photo.'],
      },
    },
  ];

  const insertReport = db.prepare(`
    INSERT INTO reports (
      id, ticket_code, title, description, category, severity, urgency_score, is_urgent,
      status, department, ward_id, address, lat, lng, image_url, after_image_url,
      embedding_json, ai_analysis_json, verification_analysis_json, reporter_id,
      assigned_worker_id, upvotes, sla_deadline, resolved_at, citizen_verified,
      citizen_feedback, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertEvent = db.prepare(`
    INSERT INTO report_events (id, report_id, actor_id, actor_name, actor_role, event_type, message, metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  seededReports.forEach((r, idx) => {
    const aiAnalysis = {
      engine: 'civicpulse-local-cv-v1',
      category: r.cat,
      confidence: Number((0.86 + (idx % 9) * 0.01).toFixed(2)),
      severity: r.sev,
      urgency_score: r.urgency,
      is_urgent: Boolean(r.urgent),
      department: r.dept,
      summary: `AI detected ${r.cat.replace(/_/g, ' ')} (${r.sev.toUpperCase()}) in ${r.addr}. Auto-routed to ${r.dept}.`,
      hazards: r.urgent ? ['High pedestrian / traffic hazard zone'] : [],
      reasoning: [
        'Spatial-texture & color-entropy analysis matched historical civic incident signatures.',
        `Geofenced to ward ${r.ward} with automatic SLA deadline.`,
      ],
    };

    const createdAt = hoursAgo(r.createdH);
    const updatedAt = hoursAgo(Math.max(1, r.createdH - 2));
    const resolvedAt =
      r.status === 'resolved_pending_verification' || r.status === 'verified_resolved'
        ? hoursAgo(Math.max(1, r.createdH - 6))
        : null;

    insertReport.run(
      r.id,
      r.ticket,
      r.title,
      r.desc,
      r.cat,
      r.sev,
      r.urgency,
      r.urgent,
      r.status,
      r.dept,
      r.ward,
      r.addr,
      r.lat,
      r.lng,
      r.img,
      r.afterImg ?? null,
      JSON.stringify(syntheticEmbedding(idx)),
      JSON.stringify(aiAnalysis),
      r.verification ? JSON.stringify(r.verification) : null,
      r.reporter,
      r.worker ?? null,
      r.upvotes,
      hoursFromNow(r.slaH),
      resolvedAt,
      r.verified ?? null,
      r.feedback ?? null,
      createdAt,
      updatedAt
    );

    insertEvent.run(
      crypto.randomUUID(),
      r.id,
      r.reporter,
      r.reporter === 'usr-citizen-1' ? 'Ananya Rao' : 'Rohan Mehta',
      'citizen',
      'reported',
      `Citizen submitted geo-tagged photo report (${r.ticket}).`,
      '{}',
      createdAt
    );

    insertEvent.run(
      crypto.randomUUID(),
      r.id,
      null,
      'CivicPulse AI Engine',
      'system',
      'ai_triaged',
      `AI classified as ${r.cat.replace(/_/g, ' ')} (${r.sev.toUpperCase()}, urgency ${r.urgency}/100) and routed to ${r.dept}.`,
      '{}',
      hoursAgo(Math.max(0.5, r.createdH - 0.1))
    );

    if (r.worker) {
      const workerName = users.find((u) => u.id === r.worker)?.name || 'Field Engineer';
      insertEvent.run(
        crypto.randomUUID(),
        r.id,
        'usr-authority-1',
        'Rajesh Kulkarni, IAS',
        'authority',
        'assigned',
        `Assigned to field engineer ${workerName} with SLA target.`,
        '{}',
        hoursAgo(Math.max(0.4, r.createdH - 1))
      );
    }

    if (r.afterImg) {
      insertEvent.run(
        crypto.randomUUID(),
        r.id,
        r.worker ?? null,
        users.find((u) => u.id === r.worker)?.name || 'Field Engineer',
        'field_worker',
        'resolution_uploaded',
        'Field engineer uploaded post-repair photo; AI visual verification passed.',
        '{}',
        resolvedAt || updatedAt
      );
    }

    if (r.verified === 1) {
      insertEvent.run(
        crypto.randomUUID(),
        r.id,
        r.reporter,
        r.reporter === 'usr-citizen-1' ? 'Ananya Rao' : 'Rohan Mehta',
        'citizen',
        'citizen_verified',
        `Citizen verified resolution: "${r.feedback}"`,
        '{}',
        hoursAgo(Math.max(0.2, r.createdH - 10))
      );
    }
  });

  // Seed initial notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (id, user_id, report_id, title, body, channel, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 'in_app', 0, ?)
  `);
  insertNotif.run(
    crypto.randomUUID(),
    'usr-citizen-1',
    'rep-1009',
    'Action Needed: Verify Repair on CP-2026-1009',
    'Field engineer Vikram Gowda uploaded an after-photo for the Jayanagar pothole repair. Please confirm if resolved.',
    hoursAgo(2)
  );
  insertNotif.run(
    crypto.randomUUID(),
    'usr-citizen-1',
    'rep-1014',
    'Action Needed: Verify Manhole Cover on CP-2026-1014',
    'Hebbal Outer Ring Road manhole cover has been replaced. Tap to compare before & after photos.',
    hoursAgo(1)
  );
  insertNotif.run(
    crypto.randomUUID(),
    'usr-authority-1',
    'rep-1002',
    'CRITICAL Hotspot Alert: Indiranagar Ward 80',
    '3 open high-severity issues clustered within 450m in Indiranagar (avg urgency 87.3).',
    hoursAgo(1)
  );
  insertNotif.run(
    crypto.randomUUID(),
    'usr-worker-1',
    'rep-1001',
    'New Critical Dispatch: CP-2026-1001',
    'Assigned deep pothole on 100 Feet Road, Indiranagar. SLA deadline in 7 hours.',
    hoursAgo(4)
  );
}

// Allow running directly via `npm run seed`
const isMain = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isMain) {
  seedDatabaseIfEmpty(process.argv.includes('--force'));
  console.log('✅ CivicPulse database seeded with Bengaluru wards, demo accounts, and GIS reports.');
}
