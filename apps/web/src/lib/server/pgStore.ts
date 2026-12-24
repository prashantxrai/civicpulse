import { Pool } from 'pg';
import type { CivicReport, ReportEvent } from '@/lib/api';
import type { StoredUser } from './auth';
import type { WardRecord } from './gis';

declare global {
  var __civicpulsePgPool: Pool | undefined;
  var __civicpulsePgSchemaReady: boolean | undefined;
}

export function getPostgresUrl(): string | null {
  const raw = (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    ''
  ).trim();
  if (raw && (raw.startsWith('postgres://') || raw.startsWith('postgresql://'))) {
    return raw;
  }
  return null;
}

export function isPostgresConfigured(): boolean {
  return Boolean(getPostgresUrl());
}

export function getPool(): Pool | null {
  const connStr = getPostgresUrl();
  if (!connStr) return null;
  if (!globalThis.__civicpulsePgPool) {
    const isLocal = connStr.includes('localhost') || connStr.includes('127.0.0.1');
    globalThis.__civicpulsePgPool = new Pool({
      connectionString: connStr,
      max: 5,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 6_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }
  return globalThis.__civicpulsePgPool;
}

async function ensureSchema(pool: Pool): Promise<void> {
  if (globalThis.__civicpulsePgSchemaReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS civicpulse_encrypted_state (
      id TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS civicpulse_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      ward_id TEXT,
      civic_score INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS civicpulse_wards (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      zone TEXT NOT NULL,
      city TEXT NOT NULL,
      department_head TEXT,
      center_lat DOUBLE PRECISION NOT NULL,
      center_lng DOUBLE PRECISION NOT NULL,
      population INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS civicpulse_reports (
      id TEXT PRIMARY KEY,
      ticket_code TEXT UNIQUE NOT NULL,
      city TEXT NOT NULL,
      ward_id TEXT NOT NULL,
      ward_name TEXT NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      urgency_score DOUBLE PRECISION NOT NULL,
      status TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      department TEXT NOT NULL,
      address TEXT NOT NULL,
      lat DOUBLE PRECISION NOT NULL,
      lng DOUBLE PRECISION NOT NULL,
      image_url TEXT,
      after_image_url TEXT,
      reporter_id TEXT NOT NULL,
      assigned_worker_id TEXT,
      contractor_name TEXT,
      repair_cost_inr INTEGER,
      warranty_breach BOOLEAN NOT NULL DEFAULT FALSE,
      upvotes INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL
    );

    CREATE TABLE IF NOT EXISTS civicpulse_events (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL,
      actor_id TEXT,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL
    );

    CREATE TABLE IF NOT EXISTS civicpulse_media (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      data BYTEA NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  globalThis.__civicpulsePgSchemaReady = true;
}

export async function readEncryptedStateFromPostgres(): Promise<string | null> {
  const pool = getPool();
  if (!pool) return null;
  try {
    await ensureSchema(pool);
    const { rows } = await pool.query<{ payload: string }>(
      'SELECT payload FROM civicpulse_encrypted_state WHERE id = $1 LIMIT 1',
      ['primary-v2']
    );
    return rows[0]?.payload ?? null;
  } catch (err) {
    console.warn('[CivicPulse PG] Read failed:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function writeEncryptedStateToPostgres(
  encryptedPayload: string,
  relationalSnapshot?: {
    users: StoredUser[];
    wards: WardRecord[];
    reports: CivicReport[];
    events: ReportEvent[];
  }
): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  try {
    await ensureSchema(pool);
    await pool.query(
      `INSERT INTO civicpulse_encrypted_state (id, payload, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      ['primary-v2', encryptedPayload]
    );

    if (relationalSnapshot) {
      try {
        await syncRelationalTables(pool, relationalSnapshot);
      } catch (err) {
        console.warn(
          '[CivicPulse PG] Non-fatal relational mirror warning:',
          err instanceof Error ? err.message : String(err)
        );
      }
    }
    return true;
  } catch (err) {
    console.warn('[CivicPulse PG] Write failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

async function syncRelationalTables(
  pool: Pool,
  snap: {
    users: StoredUser[];
    wards: WardRecord[];
    reports: CivicReport[];
    events: ReportEvent[];
  }
): Promise<void> {
  if (snap.users.length > 0) {
    await pool.query(
      `INSERT INTO civicpulse_users (id, email, name, role, department, ward_id, civic_score, updated_at)
       SELECT x.id, x.email, x.name, x.role, x.department, x.ward_id, COALESCE(x.civic_score, 0), NOW()
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id text, email text, name text, role text, department text, ward_id text, civic_score integer
       )
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email,
         name = EXCLUDED.name,
         role = EXCLUDED.role,
         department = EXCLUDED.department,
         ward_id = EXCLUDED.ward_id,
         civic_score = EXCLUDED.civic_score,
         updated_at = NOW()`,
      [JSON.stringify(snap.users)]
    );
  }

  if (snap.wards.length > 0) {
    await pool.query(
      `INSERT INTO civicpulse_wards (id, code, name, zone, city, department_head, center_lat, center_lng, population)
       SELECT x.id, x.code, x.name, x.zone, COALESCE(x.city, 'Bengaluru'), x.department_head, x.center_lat, x.center_lng, COALESCE(x.population, 0)
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id text, code text, name text, zone text, city text, department_head text,
         center_lat double precision, center_lng double precision, population integer
       )
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         zone = EXCLUDED.zone,
         city = EXCLUDED.city,
         department_head = EXCLUDED.department_head,
         center_lat = EXCLUDED.center_lat,
         center_lng = EXCLUDED.center_lng,
         population = EXCLUDED.population`,
      [JSON.stringify(snap.wards)]
    );
  }

  const keepIds = snap.reports.map((r) => r.id);
  if (keepIds.length > 0) {
    await pool.query('DELETE FROM civicpulse_reports WHERE NOT (id = ANY($1::text[]))', [keepIds]);
    await pool.query(
      `INSERT INTO civicpulse_reports (
         id, ticket_code, city, ward_id, ward_name, category, severity, urgency_score,
         status, title, description, department, address, lat, lng, image_url, after_image_url,
         reporter_id, assigned_worker_id, contractor_name, repair_cost_inr, warranty_breach,
         upvotes, created_at, updated_at
       )
       SELECT
         x.id, x.ticket_code, COALESCE(x.city, 'Bengaluru'), x.ward_id, x.ward_name, x.category,
         x.severity, x.urgency_score, x.status, x.title, x.description, x.department, x.address,
         x.lat, x.lng, x.image_url, x.after_image_url, x.reporter_id, x.assigned_worker_id,
         x.contractor_name, x.repair_cost_inr, COALESCE(x.warranty_breach, false),
         COALESCE(x.upvotes, 1), x.created_at::timestamptz, x.updated_at::timestamptz
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id text, ticket_code text, city text, ward_id text, ward_name text, category text,
         severity text, urgency_score double precision, status text, title text, description text,
         department text, address text, lat double precision, lng double precision,
         image_url text, after_image_url text, reporter_id text, assigned_worker_id text,
         contractor_name text, repair_cost_inr integer, warranty_breach boolean,
         upvotes integer, created_at text, updated_at text
       )
       ON CONFLICT (id) DO UPDATE SET
         status = EXCLUDED.status,
         urgency_score = EXCLUDED.urgency_score,
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         image_url = EXCLUDED.image_url,
         after_image_url = EXCLUDED.after_image_url,
         assigned_worker_id = EXCLUDED.assigned_worker_id,
         contractor_name = EXCLUDED.contractor_name,
         repair_cost_inr = EXCLUDED.repair_cost_inr,
         warranty_breach = EXCLUDED.warranty_breach,
         upvotes = EXCLUDED.upvotes,
         updated_at = EXCLUDED.updated_at`,
      [JSON.stringify(snap.reports)]
    );
  }

  const recentEvents = snap.events.slice(0, 150);
  if (recentEvents.length > 0) {
    await pool.query(
      `INSERT INTO civicpulse_events (id, report_id, actor_id, actor_name, actor_role, event_type, message, created_at)
       SELECT x.id, x.report_id, x.actor_id, x.actor_name, x.actor_role, x.event_type, x.message, x.created_at::timestamptz
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id text, report_id text, actor_id text, actor_name text, actor_role text,
         event_type text, message text, created_at text
       )
       ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(recentEvents)]
    );
  }
}

export async function saveMediaToPostgres(
  id: string,
  mimeType: string,
  buffer: Buffer
): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  try {
    await ensureSchema(pool);
    await pool.query(
      `INSERT INTO civicpulse_media (id, mime_type, byte_size, data, created_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (id) DO UPDATE SET mime_type = EXCLUDED.mime_type, byte_size = EXCLUDED.byte_size, data = EXCLUDED.data`,
      [id, mimeType, buffer.length, buffer]
    );
    return true;
  } catch (err) {
    console.warn('[CivicPulse PG Media] Write failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

export async function readMediaFromPostgres(
  id: string
): Promise<{ mimeType: string; data: Buffer } | null> {
  const pool = getPool();
  if (!pool) return null;
  try {
    await ensureSchema(pool);
    const { rows } = await pool.query<{ mime_type: string; data: Buffer }>(
      'SELECT mime_type, data FROM civicpulse_media WHERE id = $1 LIMIT 1',
      [id]
    );
    if (!rows[0]) return null;
    return { mimeType: rows[0].mime_type, data: rows[0].data };
  } catch {
    return null;
  }
}
