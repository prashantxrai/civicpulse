import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { getDb } from '../db/index.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { analyzeIssueWithAi, verifyResolutionWithAi } from '../services/aiClient.js';
import { assignWard, haversineMeters, type WardRecord } from '../services/gis.js';
import { broadcastEvent, createNotification } from '../services/notifications.js';

const router = Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(config.uploadsDir, { recursive: true });
    cb(null, config.uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

function hasValidImageMagicBytes(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(12);
    const read = fs.readSync(fd, header, 0, 12, 0);
    fs.closeSync(fd);
    if (read < 12) return false;
    if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return true;
    if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47) return true;
    if (header.subarray(0, 4).toString('ascii') === 'RIFF' && header.subarray(8, 12).toString('ascii') === 'WEBP') return true;
    if (header.subarray(0, 4).toString('ascii') === 'GIF8') return true;
    return false;
  } catch {
    return false;
  }
}

interface RawReportRow {
  id: string;
  ticket_code: string;
  title: string;
  description: string;
  category: string;
  severity: string;
  urgency_score: number;
  is_urgent: number;
  status: string;
  department: string;
  ward_id: string;
  ward_name?: string;
  ward_zone?: string;
  address: string;
  lat: number;
  lng: number;
  image_url: string | null;
  after_image_url: string | null;
  embedding_json: string | null;
  ai_analysis_json: string;
  verification_analysis_json: string | null;
  reporter_id: string;
  reporter_name?: string;
  assigned_worker_id: string | null;
  assigned_worker_name?: string | null;
  duplicate_of_id: string | null;
  upvotes: number;
  sla_deadline: string | null;
  resolved_at: string | null;
  citizen_verified: number | null;
  citizen_feedback: string | null;
  created_at: string;
  updated_at: string;
}

function hydrateReport(row: RawReportRow) {
  let aiAnalysis = {};
  let verificationAnalysis = null;
  try {
    aiAnalysis = JSON.parse(row.ai_analysis_json || '{}');
  } catch {
    aiAnalysis = {};
  }
  try {
    verificationAnalysis = row.verification_analysis_json
      ? JSON.parse(row.verification_analysis_json)
      : null;
  } catch {
    verificationAnalysis = null;
  }
  return {
    id: row.id,
    ticket_code: row.ticket_code,
    title: row.title,
    description: row.description,
    category: row.category,
    severity: row.severity,
    urgency_score: row.urgency_score,
    is_urgent: Boolean(row.is_urgent),
    status: row.status,
    department: row.department,
    ward_id: row.ward_id,
    ward_name: row.ward_name || row.ward_id,
    ward_zone: row.ward_zone || '',
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    image_url: row.image_url,
    after_image_url: row.after_image_url,
    ai_analysis: aiAnalysis,
    verification_analysis: verificationAnalysis,
    reporter_id: row.reporter_id,
    reporter_name: row.reporter_name || 'Citizen',
    assigned_worker_id: row.assigned_worker_id,
    assigned_worker_name: row.assigned_worker_name || null,
    duplicate_of_id: row.duplicate_of_id,
    upvotes: row.upvotes,
    sla_deadline: row.sla_deadline,
    resolved_at: row.resolved_at,
    citizen_verified: row.citizen_verified === null ? null : Boolean(row.citizen_verified),
    citizen_feedback: row.citizen_feedback,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function getNearbyCandidates(lat: number, lng: number) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, ticket_code, title, category, status, lat, lng, embedding_json
       FROM reports
       WHERE status NOT IN ('verified_resolved')`
    )
    .all() as Array<{
    id: string;
    ticket_code: string;
    title: string;
    category: string;
    status: string;
    lat: number;
    lng: number;
    embedding_json: string | null;
  }>;

  return rows
    .filter((r) => haversineMeters(lat, lng, r.lat, r.lng) <= 300)
    .map((r) => ({
      id: r.id,
      ticket_code: r.ticket_code,
      title: r.title,
      category: r.category,
      status: r.status,
      lat: r.lat,
      lng: r.lng,
      embedding: r.embedding_json ? JSON.parse(r.embedding_json) : [],
    }));
}

function selectReportById(id: string): RawReportRow | undefined {
  const db = getDb();
  return db
    .prepare(
      `SELECT r.*,
              w.name as ward_name, w.zone as ward_zone,
              u1.name as reporter_name,
              u2.name as assigned_worker_name
       FROM reports r
       LEFT JOIN wards w ON w.id = r.ward_id
       LEFT JOIN users u1 ON u1.id = r.reporter_id
       LEFT JOIN users u2 ON u2.id = r.assigned_worker_id
       WHERE r.id = ? OR r.ticket_code = ?`
    )
    .get(id, id) as unknown as RawReportRow | undefined;
}

// Live AI pre-analysis & duplicate detection before citizen submits
router.post('/analyze', optionalAuth, upload.single('image'), async (req, res) => {
  if (req.file?.path && !hasValidImageMagicBytes(req.file.path)) {
    fs.unlink(req.file.path, () => {});
    res.status(400).json({ error: 'Unsupported or invalid image file' });
    return;
  }
  const title = String(req.body?.title || '');
  const description = String(req.body?.description || '');
  const hintCategory = req.body?.category ? String(req.body.category) : undefined;
  const lat = req.body?.lat !== undefined ? Number(req.body.lat) : undefined;
  const lng = req.body?.lng !== undefined ? Number(req.body.lng) : undefined;

  const candidates =
    typeof lat === 'number' && !Number.isNaN(lat) && typeof lng === 'number' && !Number.isNaN(lng)
      ? getNearbyCandidates(lat, lng)
      : [];

  const analysis = await analyzeIssueWithAi({
    imagePath: req.file?.path,
    mimeType: req.file?.mimetype,
    title,
    description,
    hintCategory,
    lat: Number.isFinite(lat) ? lat : undefined,
    lng: Number.isFinite(lng) ? lng : undefined,
    candidates,
  });

  // Clean up temporary preview file if only analyzing
  if (req.file?.path) {
    fs.unlink(req.file.path, () => {});
  }

  let matchedWard: WardRecord | null = null;
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const db = getDb();
    const wards = db.prepare('SELECT * FROM wards').all() as unknown as WardRecord[];
    matchedWard = assignWard(lat!, lng!, wards);
  }

  res.json({
    analysis,
    ward: matchedWard ? { id: matchedWard.id, code: matchedWard.code, name: matchedWard.name, zone: matchedWard.zone } : null,
  });
});

// List reports with rich filters
router.get('/', optionalAuth, (req, res) => {
  const db = getDb();
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (req.query.status && req.query.status !== 'all') {
    clauses.push('r.status = ?');
    params.push(String(req.query.status));
  }
  if (req.query.severity && req.query.severity !== 'all') {
    clauses.push('r.severity = ?');
    params.push(String(req.query.severity));
  }
  if (req.query.category && req.query.category !== 'all') {
    clauses.push('r.category = ?');
    params.push(String(req.query.category));
  }
  if (req.query.ward_id && req.query.ward_id !== 'all') {
    clauses.push('r.ward_id = ?');
    params.push(String(req.query.ward_id));
  }
  if (req.query.assigned_worker_id) {
    clauses.push('r.assigned_worker_id = ?');
    params.push(String(req.query.assigned_worker_id));
  }
  if (req.query.reporter_id) {
    clauses.push('r.reporter_id = ?');
    params.push(String(req.query.reporter_id));
  }
  if (req.query.urgent === 'true') {
    clauses.push('r.is_urgent = 1');
  }
  if (req.query.search) {
    const q = `%${String(req.query.search).trim()}%`;
    clauses.push('(r.title LIKE ? OR r.description LIKE ? OR r.address LIKE ? OR r.ticket_code LIKE ?)');
    params.push(q, q, q, q);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT r.*,
              w.name as ward_name, w.zone as ward_zone,
              u1.name as reporter_name,
              u2.name as assigned_worker_name
       FROM reports r
       LEFT JOIN wards w ON w.id = r.ward_id
       LEFT JOIN users u1 ON u1.id = r.reporter_id
       LEFT JOIN users u2 ON u2.id = r.assigned_worker_id
       ${where}
       ORDER BY r.is_urgent DESC, r.urgency_score DESC, r.created_at DESC`
    )
    .all(...params) as unknown as RawReportRow[];

  res.json({ reports: rows.map(hydrateReport), total: rows.length });
});

// Get single report + timeline
router.get('/:id', optionalAuth, (req, res) => {
  const row = selectReportById(String(req.params.id));
  if (!row) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }

  const db = getDb();
  const events = db
    .prepare('SELECT * FROM report_events WHERE report_id = ? ORDER BY created_at ASC')
    .all(row.id);

  res.json({ report: hydrateReport(row), events });
});

// Create new civic report
router.post('/', requireAuth, upload.single('image'), async (req, res) => {
  if (req.file?.path && !hasValidImageMagicBytes(req.file.path)) {
    fs.unlink(req.file.path, () => {});
    res.status(400).json({ error: 'Unsupported or invalid image file' });
    return;
  }
  const lat = Number(req.body?.lat);
  const lng = Number(req.body?.lng);
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const address = String(req.body?.address || '').trim();
  const hintCategory = req.body?.category ? String(req.body.category) : undefined;
  const overrideSeverity = req.body?.severity ? String(req.body.severity) : undefined;

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Valid GPS coordinates (lat, lng) are required' });
    return;
  }
  if (!description && !title) {
    res.status(400).json({ error: 'Please provide a title or description of the civic issue' });
    return;
  }

  const db = getDb();
  const wards = db.prepare('SELECT * FROM wards').all() as unknown as WardRecord[];
  const ward = assignWard(lat, lng, wards);
  const candidates = getNearbyCandidates(lat, lng);

  const analysis = await analyzeIssueWithAi({
    imagePath: req.file?.path,
    mimeType: req.file?.mimetype,
    title,
    description,
    hintCategory,
    lat,
    lng,
    candidates,
  });

  const id = crypto.randomUUID();
  const seq = (db.prepare('SELECT COUNT(*) as cnt FROM reports').get() as { cnt: number }).cnt + 1001;
  const ticketCode = `CP-2026-${seq}`;
  const now = new Date();
  const nowIso = now.toISOString();
  const slaDeadline = new Date(
    now.getTime() + (analysis.recommended_sla_hours || 24) * 3600 * 1000
  ).toISOString();

  const finalCategory = hintCategory && hintCategory !== 'auto' ? hintCategory : analysis.category;
  const finalSeverity =
    overrideSeverity && ['low', 'medium', 'high', 'critical'].includes(overrideSeverity)
      ? overrideSeverity
      : analysis.severity;
  const finalTitle = title || analysis.suggested_title;
  const finalAddress = address || `${ward.name}, ${ward.zone}, ${ward.city}`;
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

  db.prepare(
    `INSERT INTO reports (
      id, ticket_code, title, description, category, severity, urgency_score, is_urgent,
      status, department, ward_id, address, lat, lng, image_url, embedding_json,
      ai_analysis_json, reporter_id, upvotes, sla_deadline, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'triaged', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
  ).run(
    id,
    ticketCode,
    finalTitle,
    description || finalTitle,
    finalCategory,
    finalSeverity,
    analysis.urgency_score,
    analysis.is_urgent || finalSeverity === 'critical' ? 1 : 0,
    analysis.department,
    ward.id,
    finalAddress,
    lat,
    lng,
    imageUrl,
    JSON.stringify(analysis.embedding || []),
    JSON.stringify({ ...analysis, embedding: undefined }),
    req.user!.sub,
    slaDeadline,
    nowIso,
    nowIso
  );

  // Reward citizen civic score
  db.prepare('UPDATE users SET civic_score = civic_score + 20 WHERE id = ?').run(req.user!.sub);

  // Audit trail events
  db.prepare(
    `INSERT INTO report_events (id, report_id, actor_id, actor_name, actor_role, event_type, message, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, 'reported', ?, '{}', ?)`
  ).run(
    crypto.randomUUID(),
    id,
    req.user!.sub,
    req.user!.name,
    req.user!.role,
    `Citizen submitted geo-tagged issue at ${finalAddress}.`,
    nowIso
  );

  db.prepare(
    `INSERT INTO report_events (id, report_id, actor_id, actor_name, actor_role, event_type, message, metadata_json, created_at)
     VALUES (?, ?, NULL, 'CivicPulse AI Engine', 'system', 'ai_triaged', ?, '{}', ?)`
  ).run(
    crypto.randomUUID(),
    id,
    `Classified via ${analysis.engine} as ${analysis.category_label} (${finalSeverity.toUpperCase()}, urgency ${analysis.urgency_score}/100). Auto-routed to ${analysis.department}.`,
    new Date(now.getTime() + 1000).toISOString()
  );

  // Notify municipal authorities
  const authorities = db
    .prepare("SELECT id FROM users WHERE role = 'authority'")
    .all() as Array<{ id: string }>;
  for (const auth of authorities) {
    await createNotification({
      userId: auth.id,
      reportId: id,
      title: `${analysis.is_urgent ? 'URGENT: ' : ''}${ticketCode} in ${ward.name}`,
      body: `${finalTitle} (${finalSeverity.toUpperCase()}) routed to ${analysis.department}.`,
    });
  }

  const created = hydrateReport(selectReportById(id)!);
  broadcastEvent('report_created', created);
  res.status(201).json({ report: created, duplicates: analysis.duplicates || [] });
});

// Upvote / confirm existing report (also used when citizen merges into a detected duplicate!)
router.post('/:id/upvote', requireAuth, (req, res) => {
  const row = selectReportById(String(req.params.id));
  if (!row) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }
  const db = getDb();
  const exists = db
    .prepare('SELECT 1 FROM report_upvotes WHERE report_id = ? AND user_id = ?')
    .get(row.id, req.user!.sub);

  if (!exists) {
    const now = new Date().toISOString();
    db.prepare('INSERT INTO report_upvotes (report_id, user_id, created_at) VALUES (?, ?, ?)').run(
      row.id,
      req.user!.sub,
      now
    );
    const boostedUrgency = Math.min(99, Math.round((row.urgency_score + 1.5) * 10) / 10);
    db.prepare('UPDATE reports SET upvotes = upvotes + 1, urgency_score = ?, updated_at = ? WHERE id = ?').run(
      boostedUrgency,
      now,
      row.id
    );
    db.prepare('UPDATE users SET civic_score = civic_score + 5 WHERE id = ?').run(req.user!.sub);
    db.prepare(
      `INSERT INTO report_events (id, report_id, actor_id, actor_name, actor_role, event_type, message, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, 'upvoted', ?, '{}', ?)`
    ).run(
      crypto.randomUUID(),
      row.id,
      req.user!.sub,
      req.user!.name,
      req.user!.role,
      `${req.user!.name} confirmed & upvoted this issue (duplicate report prevented).`,
      now
    );
  }

  const updated = hydrateReport(selectReportById(row.id)!);
  broadcastEvent('report_updated', updated);
  res.json({ report: updated, already_upvoted: Boolean(exists) });
});

// Authority assigns field worker + SLA deadline
router.patch('/:id/assign', requireAuth, requireRole('authority'), async (req, res) => {
  const row = selectReportById(String(req.params.id));
  if (!row) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }

  const workerId = String(req.body?.worker_id || '').trim();
  const slaDeadline = req.body?.sla_deadline ? String(req.body.sla_deadline) : row.sla_deadline;
  const note = String(req.body?.note || '').trim();

  const db = getDb();
  const worker = db
    .prepare("SELECT id, name, department FROM users WHERE id = ? AND role = 'field_worker'")
    .get(workerId) as { id: string; name: string; department: string | null } | undefined;

  if (!worker) {
    res.status(400).json({ error: 'Valid field worker ID is required' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE reports
     SET assigned_worker_id = ?, status = 'assigned', sla_deadline = ?, updated_at = ?
     WHERE id = ?`
  ).run(worker.id, slaDeadline, now, row.id);

  db.prepare(
    `INSERT INTO report_events (id, report_id, actor_id, actor_name, actor_role, event_type, message, metadata_json, created_at)
     VALUES (?, ?, ?, ?, 'authority', 'assigned', ?, '{}', ?)`
  ).run(
    crypto.randomUUID(),
    row.id,
    req.user!.sub,
    req.user!.name,
    `Assigned to ${worker.name}${note ? ` — "${note}"` : ''}.`,
    now
  );

  await createNotification({
    userId: worker.id,
    reportId: row.id,
    title: `Dispatched: ${row.ticket_code}`,
    body: `Assigned to you at ${row.address}. Severity: ${row.severity.toUpperCase()}.`,
  });
  await createNotification({
    userId: row.reporter_id,
    reportId: row.id,
    title: `Field Engineer Assigned (${row.ticket_code})`,
    body: `${worker.name} has been assigned to resolve "${row.title}".`,
  });

  const updated = hydrateReport(selectReportById(row.id)!);
  broadcastEvent('report_updated', updated);
  res.json({ report: updated });
});

// Update progress status (in_progress, triaged, etc.)
router.patch('/:id/status', requireAuth, requireRole('authority', 'field_worker'), async (req, res) => {
  const row = selectReportById(String(req.params.id));
  if (!row) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }

  const allowed = ['reported', 'triaged', 'assigned', 'in_progress', 'reopened'];
  const status = String(req.body?.status || '');
  const note = String(req.body?.note || '').trim();
  if (!allowed.includes(status)) {
    res.status(400).json({ error: `Status must be one of: ${allowed.join(', ')}` });
    return;
  }

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare('UPDATE reports SET status = ?, updated_at = ? WHERE id = ?').run(status, now, row.id);

  db.prepare(
    `INSERT INTO report_events (id, report_id, actor_id, actor_name, actor_role, event_type, message, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, 'status_changed', ?, '{}', ?)`
  ).run(
    crypto.randomUUID(),
    row.id,
    req.user!.sub,
    req.user!.name,
    req.user!.role,
    `Status updated to ${status.replace(/_/g, ' ')}${note ? `: "${note}"` : ''}.`,
    now
  );

  await createNotification({
    userId: row.reporter_id,
    reportId: row.id,
    title: `Progress Update: ${row.ticket_code}`,
    body: `Issue status changed to ${status.replace(/_/g, ' ').toUpperCase()}.`,
  });

  const updated = hydrateReport(selectReportById(row.id)!);
  broadcastEvent('report_updated', updated);
  res.json({ report: updated });
});

// Field Worker uploads post-repair after-photo -> AI before/after verification -> pending citizen confirmation
router.post(
  '/:id/resolve',
  requireAuth,
  requireRole('field_worker', 'authority'),
  upload.single('after_image'),
  async (req, res) => {
    const row = selectReportById(String(req.params.id));
    if (!row) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'An after-repair verification photograph is required' });
      return;
    }
    if (!hasValidImageMagicBytes(req.file.path)) {
      fs.unlink(req.file.path, () => {});
      res.status(400).json({ error: 'Unsupported or invalid image file' });
      return;
    }
    if (row.status === 'verified_resolved') {
      fs.unlink(req.file.path, () => {});
      res.status(409).json({ error: 'Verified closed tickets cannot be overwritten' });
      return;
    }

    const note = String(req.body?.note || 'Field repair completed and site inspected.').trim().slice(0, 500);
    const afterUrl = `/uploads/${req.file.filename}`;

    let verificationResult = null;
    if (row.image_url && row.image_url.startsWith('/uploads/')) {
      const beforeFilename = row.image_url.replace(/^\/uploads\//, '');
      const uploadsRoot = path.resolve(config.uploadsDir);
      const beforeFullPath = path.resolve(uploadsRoot, beforeFilename);
      if (beforeFullPath.startsWith(uploadsRoot + path.sep) && fs.existsSync(beforeFullPath)) {
        verificationResult = await verifyResolutionWithAi({
          beforePath: beforeFullPath,
          afterPath: req.file.path,
          category: row.category,
        });
      }
    }

    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE reports
       SET after_image_url = ?,
           verification_analysis_json = ?,
           status = 'resolved_pending_verification',
           resolved_at = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(
      afterUrl,
      verificationResult ? JSON.stringify(verificationResult) : null,
      now,
      now,
      row.id
    );

    db.prepare(
      `INSERT INTO report_events (id, report_id, actor_id, actor_name, actor_role, event_type, message, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, 'resolution_uploaded', ?, '{}', ?)`
    ).run(
      crypto.randomUUID(),
      row.id,
      req.user!.sub,
      req.user!.name,
      req.user!.role,
      `Uploaded after-repair photo: "${note}".${
        verificationResult ? ` AI Verifier score: ${verificationResult.verification_score}/100.` : ''
      }`,
      now
    );

    await createNotification({
      userId: row.reporter_id,
      reportId: row.id,
      title: `Verify Resolution: ${row.ticket_code}`,
      body: `${req.user!.name} uploaded an after-photo for "${row.title}". Please confirm whether the issue is resolved.`,
    });

    const updated = hydrateReport(selectReportById(row.id)!);
    broadcastEvent('report_updated', updated);
    res.json({ report: updated, verification: verificationResult });
  }
);

// Citizen verifies (approves or rejects/reopens) the field worker's resolution
router.post('/:id/verify', requireAuth, async (req, res) => {
  const row = selectReportById(String(req.params.id));
  if (!row) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }

  // Enforce ownership: only original reporter or municipal authority can verify/reopen
  if (row.reporter_id !== req.user!.sub && req.user!.role !== 'authority') {
    res.status(403).json({
      error: 'Only the original reporter or a municipal authority can verify resolution',
    });
    return;
  }

  if (typeof req.body?.approved !== 'boolean') {
    res.status(400).json({ error: 'Boolean approved decision is required' });
    return;
  }

  const approved = req.body.approved;
  if (row.status === 'verified_resolved' && approved) {
    res.status(409).json({ error: 'Ticket is already verified resolved' });
    return;
  }
  if (
    row.status !== 'resolved_pending_verification' &&
    !(row.status === 'verified_resolved' && !approved)
  ) {
    res.status(409).json({ error: 'Ticket is not awaiting citizen verification' });
    return;
  }

  const feedback = String(req.body?.feedback || '').trim().slice(0, 500);
  const nextStatus = approved ? 'verified_resolved' : 'reopened';
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE reports
     SET status = ?, citizen_verified = ?, citizen_feedback = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextStatus, approved ? 1 : 0, feedback || null, now, row.id);

  if (approved && row.citizen_verified !== 1) {
    db.prepare('UPDATE users SET civic_score = civic_score + 15 WHERE id = ?').run(req.user!.sub);
  }

  db.prepare(
    `INSERT INTO report_events (id, report_id, actor_id, actor_name, actor_role, event_type, message, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '{}', ?)`
  ).run(
    crypto.randomUUID(),
    row.id,
    req.user!.sub,
    req.user!.name,
    req.user!.role,
    approved ? 'citizen_verified' : 'citizen_reopened',
    approved
      ? `Citizen confirmed resolution${feedback ? `: "${feedback}"` : '.'}`
      : `Citizen rejected resolution and reopened ticket${feedback ? `: "${feedback}"` : '.'}`,
    now
  );

  if (row.assigned_worker_id) {
    await createNotification({
      userId: row.assigned_worker_id,
      reportId: row.id,
      title: approved ? `Verified Closed: ${row.ticket_code}` : `Reopened by Citizen: ${row.ticket_code}`,
      body: approved
        ? `Citizen confirmed the fix for "${row.title}". Great work!`
        : `Citizen marked "${row.title}" as unresolved: ${feedback || 'Requires re-inspection.'}`,
    });
  }

  const updated = hydrateReport(selectReportById(row.id)!);
  broadcastEvent('report_updated', updated);
  res.json({ report: updated });
});

export default router;
