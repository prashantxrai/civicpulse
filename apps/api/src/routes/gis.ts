import { Router } from 'express';
import { getDb } from '../db/index.js';
import { checkAiHealth } from '../services/aiClient.js';
import { detectHotspots, type SpatialReport, type WardRecord } from '../services/gis.js';

const router = Router();

router.get('/wards', (_req, res) => {
  const db = getDb();
  const wards = db
    .prepare(
      `SELECT w.*,
              COUNT(r.id) as total_reports,
              SUM(CASE WHEN r.status != 'verified_resolved' THEN 1 ELSE 0 END) as open_reports,
              SUM(CASE WHEN r.status = 'verified_resolved' THEN 1 ELSE 0 END) as resolved_reports,
              SUM(CASE WHEN r.is_urgent = 1 AND r.status != 'verified_resolved' THEN 1 ELSE 0 END) as urgent_reports,
              ROUND(AVG(CASE WHEN r.status != 'verified_resolved' THEN r.urgency_score END), 1) as avg_open_urgency
       FROM wards w
       LEFT JOIN reports r ON r.ward_id = w.id
       GROUP BY w.id
       ORDER BY open_reports DESC, w.name ASC`
    )
    .all();

  res.json({ wards });
});

router.get('/hotspots', (req, res) => {
  const eps = Number(req.query.radius_m || 750);
  const minPts = Number(req.query.min_points || 2);
  const db = getDb();
  const wards = db.prepare('SELECT * FROM wards').all() as unknown as WardRecord[];
  const wardsById = new Map(wards.map((w) => [w.id, w]));

  const reports = db
    .prepare(
      `SELECT id, ticket_code, title, category, severity, urgency_score, status, ward_id, lat, lng
       FROM reports`
    )
    .all() as unknown as SpatialReport[];

  const hotspots = detectHotspots(
    reports,
    wardsById,
    Number.isFinite(eps) ? eps : 750,
    Number.isFinite(minPts) ? minPts : 2
  );

  res.json({ hotspots, algorithm: 'DBSCAN-Geo (PostGIS ST_ClusterDBSCAN parity)', eps_meters: eps });
});

router.get('/analytics', async (_req, res) => {
  const db = getDb();

  const summary = db
    .prepare(
      `SELECT
        COUNT(*) as total_reports,
        SUM(CASE WHEN status NOT IN ('verified_resolved') THEN 1 ELSE 0 END) as open_reports,
        SUM(CASE WHEN status = 'verified_resolved' THEN 1 ELSE 0 END) as verified_resolved,
        SUM(CASE WHEN status = 'resolved_pending_verification' THEN 1 ELSE 0 END) as pending_verification,
        SUM(CASE WHEN is_urgent = 1 AND status NOT IN ('verified_resolved') THEN 1 ELSE 0 END) as urgent_open,
        SUM(CASE WHEN status IN ('reported', 'triaged') THEN 1 ELSE 0 END) as unassigned_queue,
        ROUND(AVG(urgency_score), 1) as avg_urgency
       FROM reports`
    )
    .get() as Record<string, number>;

  const byCategory = db
    .prepare(
      `SELECT category,
              COUNT(*) as total,
              SUM(CASE WHEN status != 'verified_resolved' THEN 1 ELSE 0 END) as open,
              SUM(CASE WHEN status = 'verified_resolved' THEN 1 ELSE 0 END) as resolved
       FROM reports
       GROUP BY category
       ORDER BY total DESC`
    )
    .all();

  const bySeverity = db
    .prepare(
      `SELECT severity, COUNT(*) as count
       FROM reports
       WHERE status != 'verified_resolved'
       GROUP BY severity`
    )
    .all();

  const byDepartment = db
    .prepare(
      `SELECT department,
              COUNT(*) as total,
              SUM(CASE WHEN status = 'verified_resolved' THEN 1 ELSE 0 END) as resolved,
              SUM(CASE WHEN status != 'verified_resolved' THEN 1 ELSE 0 END) as open
       FROM reports
       GROUP BY department
       ORDER BY open DESC`
    )
    .all();

  const wards = db.prepare('SELECT * FROM wards').all() as unknown as WardRecord[];
  const wardsById = new Map(wards.map((w) => [w.id, w]));
  const spatial = db
    .prepare('SELECT id, ticket_code, title, category, severity, urgency_score, status, ward_id, lat, lng FROM reports')
    .all() as unknown as SpatialReport[];
  const hotspots = detectHotspots(spatial, wardsById);
  const aiStatus = await checkAiHealth();

  const total = summary.total_reports || 1;
  const resolutionRate = Math.round(((summary.verified_resolved || 0) / total) * 100);

  res.json({
    summary: {
      ...summary,
      hotspot_count: hotspots.length,
      resolution_rate_pct: resolutionRate,
    },
    by_category: byCategory,
    by_severity: bySeverity,
    by_department: byDepartment,
    hotspots,
    ai_engine: aiStatus,
  });
});

export default router;
