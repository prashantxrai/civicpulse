import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { hashPassword, optionalAuth, requireAuth, signJwt, verifyPassword, type UserRole } from '../middleware/auth.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email().max(120),
  password: z.string().min(6).max(100),
  phone: z.string().max(32).optional(),
  ward_id: z.string().max(48).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  phone: string | null;
  department: string | null;
  ward_id: string | null;
  civic_score: number;
  created_at: string;
}

function sanitizeUser(u: UserRow) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    phone: u.phone,
    department: u.department,
    ward_id: u.ward_id,
    civic_score: u.civic_score,
    created_at: u.created_at,
  };
}

router.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid registration data', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const email = parsed.data.email.toLowerCase().trim();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(parsed.data.password);

  // Public registration always provisions citizen accounts to prevent privilege escalation
  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, role, phone, department, ward_id, civic_score, created_at)
     VALUES (?, ?, ?, ?, 'citizen', ?, NULL, ?, 25, ?)`
  ).run(
    id,
    parsed.data.name.trim(),
    email,
    passwordHash,
    parsed.data.phone || null,
    parsed.data.ward_id || 'ward-080',
    now
  );

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow;
  const token = signJwt({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    department: user.department,
    ward_id: user.ward_id,
  });

  res.status(201).json({ token, user: sanitizeUser(user) });
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }
  const db = getDb();
  const user = db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(parsed.data.email.toLowerCase().trim()) as unknown as UserRow | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = signJwt({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    department: user.department,
    ward_id: user.ward_id,
  });

  res.json({ token, user: sanitizeUser(user) });
});

router.post('/demo-login', (req, res) => {
  if (process.env.DISABLE_DEMO_LOGIN === 'true') {
    res.status(403).json({ error: 'Demo passwordless switching is disabled in strict mode' });
    return;
  }
  const role = req.body?.role as UserRole | undefined;
  const emailByRole: Record<UserRole, string> = {
    citizen: 'citizen@civicpulse.in',
    authority: 'authority@civicpulse.in',
    field_worker: 'worker@civicpulse.in',
  };

  if (!role || !emailByRole[role]) {
    res.status(400).json({ error: 'Specify role: citizen, authority, or field_worker' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(emailByRole[role]) as unknown as UserRow | undefined;

  if (!user) {
    res.status(404).json({ error: 'Demo user not seeded' });
    return;
  }

  const token = signJwt({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    department: user.department,
    ward_id: user.ward_id,
  });

  res.json({ token, user: sanitizeUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  const user = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(req.user!.sub) as unknown as UserRow | undefined;

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const unread = db
    .prepare('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(user.id) as { cnt: number };

  res.json({ user: sanitizeUser(user), unread_notifications: unread.cnt });
});

router.get('/workers', optionalAuth, (req, res) => {
  const db = getDb();
  const includePii = req.user?.role === 'authority';
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.department, u.ward_id, w.name as ward_name,
              (SELECT COUNT(*) FROM reports r WHERE r.assigned_worker_id = u.id AND r.status NOT IN ('verified_resolved')) as active_tasks
       FROM users u
       LEFT JOIN wards w ON w.id = u.ward_id
       WHERE u.role = 'field_worker'
       ORDER BY u.name ASC`
    )
    .all() as Array<Record<string, unknown>>;
  const workers = rows.map((u) => ({
    id: u.id,
    name: u.name,
    ...(includePii ? { email: u.email, phone: u.phone } : {}),
    department: u.department,
    ward_id: u.ward_id,
    ward_name: u.ward_name,
    active_tasks: u.active_tasks,
  }));
  res.json({ workers });
});

router.post('/fcm-token', requireAuth, (req, res) => {
  const token = typeof req.body?.fcm_token === 'string' ? req.body.fcm_token.trim() : '';
  if (!token) {
    res.status(400).json({ error: 'fcm_token is required' });
    return;
  }
  const db = getDb();
  db.prepare('UPDATE users SET fcm_token = ? WHERE id = ?').run(token, req.user!.sub);
  res.json({ ok: true });
});

export default router;
