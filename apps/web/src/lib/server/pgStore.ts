import { Pool } from 'pg';
import type { CivicReport, ReportEvent } from '@/lib/api';
import type { StoredUser } from './auth';
import type { WardRecord } from './gis';

declare global {
  var __civicpulsePgPool: Pool | undefined;
  var __civicpulsePgSchemaReady: boolean | undefined;
  var __civicpulsePgInitPromise: Promise<void> | undefined;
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
      max: 8,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 6_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }
  return globalThis.__civicpulsePgPool;
}

async function ensureSchema(pool: Pool): Promise<void> {
  if (globalThis.__civicpulsePgSchemaReady) return;
  if (globalThis.__civicpulsePgInitPromise) {
    await globalThis.__civicpulsePgInitPromise;
    return;
  }

  globalThis.__civicpulsePgInitPromise = (async () => {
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
        phone TEXT,
        department TEXT,
        ward_id TEXT,
        civic_score INTEGER NOT NULL DEFAULT 0,
        email_verified BOOLEAN NOT NULL DEFAULT FALSE,
        mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE civicpulse_users ADD COLUMN IF NOT EXISTS phone TEXT;
      ALTER TABLE civicpulse_users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE civicpulse_users ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE;

      CREATE TABLE IF NOT EXISTS civicpulse_wards (
        id TEXT PRIMARY KEY,
        code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        zone TEXT NOT NULL,
        city TEXT NOT NULL,
        department_head TEXT,
        center_lat DOUBLE PRECISION NOT NULL,
        center_lng DOUBLE PRECISION NOT NULL,
        population INTEGER NOT NULL DEFAULT 0,
        polygon_json JSONB
      );

      ALTER TABLE civicpulse_wards ADD COLUMN IF NOT EXISTS polygon_json JSONB;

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
        full_json JSONB,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL
      );

      ALTER TABLE civicpulse_reports ADD COLUMN IF NOT EXISTS full_json JSONB;
      CREATE INDEX IF NOT EXISTS idx_cp_reports_city_urgency ON civicpulse_reports (city, urgency_score DESC);
      CREATE INDEX IF NOT EXISTS idx_cp_reports_status ON civicpulse_reports (status);
      CREATE INDEX IF NOT EXISTS idx_cp_reports_lat_lng ON civicpulse_reports (lat, lng);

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

      CREATE INDEX IF NOT EXISTS idx_cp_events_report_created ON civicpulse_events (report_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS civicpulse_media (
        id TEXT PRIMARY KEY,
        mime_type TEXT NOT NULL,
        byte_size INTEGER NOT NULL,
        data BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS civicpulse_rate_limits (
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL,
        reset_at BIGINT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS civicpulse_revoked_tokens (
        jti TEXT PRIMARY KEY,
        expires_at BIGINT NOT NULL,
        revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS civicpulse_password_resets (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at BIGINT NOT NULL,
        used BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS civicpulse_email_outbox (
        id TEXT PRIMARY KEY,
        recipient TEXT NOT NULL,
        subject TEXT NOT NULL,
        body TEXT NOT NULL,
        provider TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS civicpulse_telemetry (
        id TEXT PRIMARY KEY,
        route TEXT NOT NULL,
        method TEXT NOT NULL,
        status_code INTEGER NOT NULL,
        latency_ms INTEGER NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    globalThis.__civicpulsePgSchemaReady = true;
  })().finally(() => {
    globalThis.__civicpulsePgInitPromise = undefined;
  });

  await globalThis.__civicpulsePgInitPromise;
}

/**
 * Serializes multi-step state read-modify-write operations across serverless instances
 * using a transaction-scoped PostgreSQL advisory lock.
 */
export async function withPgTransactionLock<T>(fn: () => Promise<T>): Promise<T> {
  const pool = getPool();
  if (!pool) return fn();
  await ensureSchema(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(948201)');
    const result = await fn();
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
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
    const safeUsers = snap.users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      phone: u.phone ?? null,
      department: u.department ?? null,
      ward_id: u.ward_id ?? null,
      civic_score: u.civic_score ?? 0,
      email_verified: Boolean(u.email_verified),
      mfa_enabled: Boolean(u.mfa_enabled),
    }));
    await pool.query(
      `INSERT INTO civicpulse_users (
         id, email, name, role, phone, department, ward_id, civic_score, email_verified, mfa_enabled, updated_at
       )
       SELECT x.id, x.email, x.name, x.role, x.phone, x.department, x.ward_id,
              COALESCE(x.civic_score, 0), COALESCE(x.email_verified, false), COALESCE(x.mfa_enabled, false), NOW()
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id text, email text, name text, role text, phone text, department text, ward_id text,
         civic_score integer, email_verified boolean, mfa_enabled boolean
       )
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email,
         name = EXCLUDED.name,
         role = EXCLUDED.role,
         phone = EXCLUDED.phone,
         department = EXCLUDED.department,
         ward_id = EXCLUDED.ward_id,
         civic_score = EXCLUDED.civic_score,
         email_verified = EXCLUDED.email_verified,
         mfa_enabled = EXCLUDED.mfa_enabled,
         updated_at = NOW()`,
      [JSON.stringify(safeUsers)]
    );
  }

  if (snap.wards.length > 0) {
    const wardsPayload = snap.wards.map((w) => ({
      ...w,
      city: w.city || 'Bengaluru',
      polygon_json: w.polygon || null,
    }));
    await pool.query(
      `INSERT INTO civicpulse_wards (
         id, code, name, zone, city, department_head, center_lat, center_lng, population, polygon_json
       )
       SELECT x.id, x.code, x.name, x.zone, x.city, x.department_head,
              x.center_lat, x.center_lng, COALESCE(x.population, 0), x.polygon_json
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id text, code text, name text, zone text, city text, department_head text,
         center_lat double precision, center_lng double precision, population integer, polygon_json jsonb
       )
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         zone = EXCLUDED.zone,
         city = EXCLUDED.city,
         department_head = EXCLUDED.department_head,
         center_lat = EXCLUDED.center_lat,
         center_lng = EXCLUDED.center_lng,
         population = EXCLUDED.population,
         polygon_json = EXCLUDED.polygon_json`,
      [JSON.stringify(wardsPayload)]
    );
  }

  const keepIds = snap.reports.map((r) => r.id);
  if (keepIds.length > 0) {
    await pool.query('DELETE FROM civicpulse_reports WHERE NOT (id = ANY($1::text[]))', [keepIds]);
    const reportsPayload = snap.reports.map((r) => ({
      id: r.id,
      ticket_code: r.ticket_code,
      city: r.city || 'Bengaluru',
      ward_id: r.ward_id,
      ward_name: r.ward_name,
      category: r.category,
      severity: r.severity,
      urgency_score: r.urgency_score,
      status: r.status,
      title: r.title,
      description: r.description,
      department: r.department,
      address: r.address,
      lat: r.lat,
      lng: r.lng,
      image_url: r.image_url,
      after_image_url: r.after_image_url,
      reporter_id: r.reporter_id,
      assigned_worker_id: r.assigned_worker_id,
      contractor_name: r.contractor_name ?? null,
      repair_cost_inr: r.repair_cost_inr ?? null,
      warranty_breach: Boolean(r.warranty_breach),
      upvotes: r.upvotes,
      full_json: r,
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));
    await pool.query(
      `INSERT INTO civicpulse_reports (
         id, ticket_code, city, ward_id, ward_name, category, severity, urgency_score,
         status, title, description, department, address, lat, lng, image_url, after_image_url,
         reporter_id, assigned_worker_id, contractor_name, repair_cost_inr, warranty_breach,
         upvotes, full_json, created_at, updated_at
       )
       SELECT
         x.id, x.ticket_code, x.city, x.ward_id, x.ward_name, x.category,
         x.severity, x.urgency_score, x.status, x.title, x.description, x.department, x.address,
         x.lat, x.lng, x.image_url, x.after_image_url, x.reporter_id, x.assigned_worker_id,
         x.contractor_name, x.repair_cost_inr, COALESCE(x.warranty_breach, false),
         COALESCE(x.upvotes, 1), x.full_json, x.created_at::timestamptz, x.updated_at::timestamptz
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id text, ticket_code text, city text, ward_id text, ward_name text, category text,
         severity text, urgency_score double precision, status text, title text, description text,
         department text, address text, lat double precision, lng double precision,
         image_url text, after_image_url text, reporter_id text, assigned_worker_id text,
         contractor_name text, repair_cost_inr integer, warranty_breach boolean,
         upvotes integer, full_json jsonb, created_at text, updated_at text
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
         full_json = EXCLUDED.full_json,
         updated_at = EXCLUDED.updated_at`,
      [JSON.stringify(reportsPayload)]
    );
  }

  if (snap.events.length > 0) {
    await pool.query(
      `INSERT INTO civicpulse_events (id, report_id, actor_id, actor_name, actor_role, event_type, message, created_at)
       SELECT x.id, x.report_id, x.actor_id, x.actor_name, x.actor_role, x.event_type, x.message, x.created_at::timestamptz
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id text, report_id text, actor_id text, actor_name text, actor_role text,
         event_type text, message text, created_at text
       )
       ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(snap.events.slice(0, 500))]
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

export async function incrementPgRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<{ allowed: boolean; retryAfterSec: number; remaining: number } | null> {
  const pool = getPool();
  if (!pool) return null;
  try {
    await ensureSchema(pool);
    const now = Date.now();
    const nextReset = now + params.windowMs;
    const { rows } = await pool.query<{ count: number; reset_at: string }>(
      `INSERT INTO civicpulse_rate_limits (key, count, reset_at)
       VALUES ($1, 1, $3)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN civicpulse_rate_limits.reset_at <= $2 THEN 1 ELSE civicpulse_rate_limits.count + 1 END,
         reset_at = CASE WHEN civicpulse_rate_limits.reset_at <= $2 THEN $3 ELSE civicpulse_rate_limits.reset_at END
       RETURNING count, reset_at`,
      [params.key, now, nextReset]
    );
    const count = Number(rows[0]?.count ?? 1);
    const resetAt = Number(rows[0]?.reset_at ?? nextReset);
    const retryAfterSec = Math.max(1, Math.ceil((resetAt - now) / 1000));
    if (count > params.limit) {
      return { allowed: false, retryAfterSec, remaining: 0 };
    }
    return {
      allowed: true,
      retryAfterSec,
      remaining: Math.max(0, params.limit - count),
    };
  } catch {
    return null;
  }
}

export async function revokeTokenPg(jti: string, expiresAtMs: number): Promise<void> {
  const pool = getPool();
  if (!pool || !jti) return;
  try {
    await ensureSchema(pool);
    await pool.query(
      `INSERT INTO civicpulse_revoked_tokens (jti, expires_at, revoked_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (jti) DO NOTHING`,
      [jti, expiresAtMs]
    );
    await pool.query('DELETE FROM civicpulse_revoked_tokens WHERE expires_at < $1', [Date.now()]);
  } catch {
    // non-fatal
  }
}

export async function isTokenRevokedPg(jti: string): Promise<boolean> {
  const pool = getPool();
  if (!pool || !jti) return false;
  try {
    await ensureSchema(pool);
    const { rows } = await pool.query<{ jti: string }>(
      'SELECT jti FROM civicpulse_revoked_tokens WHERE jti = $1 AND expires_at >= $2 LIMIT 1',
      [jti, Date.now()]
    );
    return rows.length > 0;
  } catch {
    return false;
  }
}

export async function createPasswordResetPg(
  tokenHash: string,
  userId: string,
  expiresAtMs: number
): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  await ensureSchema(pool);
  await pool.query(
    `INSERT INTO civicpulse_password_resets (token_hash, user_id, expires_at, used)
     VALUES ($1, $2, $3, FALSE)
     ON CONFLICT (token_hash) DO UPDATE SET user_id = EXCLUDED.user_id, expires_at = EXCLUDED.expires_at, used = FALSE`,
    [tokenHash, userId, expiresAtMs]
  );
}

export async function consumePasswordResetPg(tokenHash: string): Promise<string | null> {
  const pool = getPool();
  if (!pool) return null;
  await ensureSchema(pool);
  const { rows } = await pool.query<{ user_id: string }>(
    `UPDATE civicpulse_password_resets
     SET used = TRUE
     WHERE token_hash = $1 AND used = FALSE AND expires_at >= $2
     RETURNING user_id`,
    [tokenHash, Date.now()]
  );
  return rows[0]?.user_id ?? null;
}

export async function saveEmailOutboxPg(params: {
  id: string;
  recipient: string;
  subject: string;
  body: string;
  provider: string;
  status: string;
}): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  try {
    await ensureSchema(pool);
    await pool.query(
      `INSERT INTO civicpulse_email_outbox (id, recipient, subject, body, provider, status)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [params.id, params.recipient, params.subject, params.body, params.provider, params.status]
    );
  } catch {
    // non-fatal
  }
}

export async function recordTelemetryPg(params: {
  id: string;
  route: string;
  method: string;
  status_code: number;
  latency_ms: number;
}): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  try {
    await ensureSchema(pool);
    await pool.query(
      `INSERT INTO civicpulse_telemetry (id, route, method, status_code, latency_ms)
       VALUES ($1, $2, $3, $4, $5)`,
      [params.id, params.route, params.method, params.status_code, params.latency_ms]
    );
  } catch {
    // non-fatal
  }
}

export async function getTelemetrySummaryPg() {
  const pool = getPool();
  if (!pool) return null;
  try {
    await ensureSchema(pool);
    const { rows: counts } = await pool.query<{
      users: number;
      wards: number;
      reports: number;
      events: number;
      media_blobs: number;
      rate_limit_keys: number;
      revoked_tokens: number;
      emails_sent: number;
      telemetry_samples: number;
    }>(`
      SELECT
        (SELECT count(*)::int FROM civicpulse_users) AS users,
        (SELECT count(*)::int FROM civicpulse_wards) AS wards,
        (SELECT count(*)::int FROM civicpulse_reports) AS reports,
        (SELECT count(*)::int FROM civicpulse_events) AS events,
        (SELECT count(*)::int FROM civicpulse_media) AS media_blobs,
        (SELECT count(*)::int FROM civicpulse_rate_limits) AS rate_limit_keys,
        (SELECT count(*)::int FROM civicpulse_revoked_tokens WHERE expires_at >= ${(Date.now())}) AS revoked_tokens,
        (SELECT count(*)::int FROM civicpulse_email_outbox) AS emails_sent,
        (SELECT count(*)::int FROM civicpulse_telemetry) AS telemetry_samples
    `);
    const { rows: outbox } = await pool.query<{
      id: string;
      recipient: string;
      subject: string;
      provider: string;
      status: string;
      created_at: string;
    }>(
      'SELECT id, recipient, subject, provider, status, created_at FROM civicpulse_email_outbox ORDER BY created_at DESC LIMIT 6'
    );
    return {
      postgres_connected: true,
      tables: counts[0],
      recent_outbox: outbox,
    };
  } catch {
    return null;
  }
}
