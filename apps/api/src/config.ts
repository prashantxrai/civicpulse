import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

function resolveJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production environment');
  }
  return EPHEMERAL_DEV_SECRET;
}

export const config = {
  port: Number(process.env.PORT || 4000),
  jwtSecret: resolveJwtSecret(),
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://127.0.0.1:8001',
  fcmServerKey: process.env.FCM_SERVER_KEY || '',
  dbPath: process.env.SQLITE_PATH || path.resolve(__dirname, '../data/civicpulse.db'),
  uploadsDir: path.resolve(__dirname, '../uploads'),
  publicApiUrl: process.env.PUBLIC_API_URL || 'http://localhost:4000',
};
