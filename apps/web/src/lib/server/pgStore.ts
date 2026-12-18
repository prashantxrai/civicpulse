import { Pool } from 'pg';

declare global {
  var __civicpulsePgPool: Pool | undefined;
}

export function isPostgresConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && (url.startsWith('postgres://') || url.startsWith('postgresql://')));
}

function getPool(): Pool | null {
  if (!isPostgresConfigured()) return null;
  if (!globalThis.__civicpulsePgPool) {
    const connStr = process.env.DATABASE_URL!.trim();
    const isLocal = connStr.includes('localhost') || connStr.includes('127.0.0.1');
    globalThis.__civicpulsePgPool = new Pool({
      connectionString: connStr,
      max: 5,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 5_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }
  return globalThis.__civicpulsePgPool;
}

async function ensureTable(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS civicpulse_encrypted_state (
      id TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

export async function readEncryptedStateFromPostgres(): Promise<string | null> {
  const pool = getPool();
  if (!pool) return null;
  try {
    await ensureTable(pool);
    const { rows } = await pool.query<{ payload: string }>(
      'SELECT payload FROM civicpulse_encrypted_state WHERE id = $1 LIMIT 1',
      ['primary-v2']
    );
    return rows[0]?.payload ?? null;
  } catch {
    return null;
  }
}

export async function writeEncryptedStateToPostgres(encryptedPayload: string): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  try {
    await ensureTable(pool);
    await pool.query(
      `INSERT INTO civicpulse_encrypted_state (id, payload, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      ['primary-v2', encryptedPayload]
    );
    return true;
  } catch {
    return false;
  }
}
