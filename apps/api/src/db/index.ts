import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  fs.mkdirSync(config.uploadsDir, { recursive: true });

  const db = new DatabaseSync(config.dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS wards (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      zone TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT 'Bengaluru',
      department_head TEXT NOT NULL,
      center_lat REAL NOT NULL,
      center_lng REAL NOT NULL,
      radius_meters REAL NOT NULL DEFAULT 1800,
      population INTEGER NOT NULL DEFAULT 45000,
      sla_hours_critical INTEGER NOT NULL DEFAULT 12,
      sla_hours_high INTEGER NOT NULL DEFAULT 24,
      sla_hours_medium INTEGER NOT NULL DEFAULT 72,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('citizen', 'authority', 'field_worker')),
      phone TEXT,
      department TEXT,
      ward_id TEXT REFERENCES wards(id),
      fcm_token TEXT,
      civic_score INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      ticket_code TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'medium',
      urgency_score REAL NOT NULL DEFAULT 50.0,
      is_urgent INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'reported',
      department TEXT NOT NULL,
      ward_id TEXT NOT NULL REFERENCES wards(id),
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      image_url TEXT,
      after_image_url TEXT,
      embedding_json TEXT,
      ai_analysis_json TEXT NOT NULL DEFAULT '{}',
      verification_analysis_json TEXT,
      reporter_id TEXT NOT NULL REFERENCES users(id),
      assigned_worker_id TEXT REFERENCES users(id),
      duplicate_of_id TEXT REFERENCES reports(id),
      upvotes INTEGER NOT NULL DEFAULT 1,
      sla_deadline TEXT,
      resolved_at TEXT,
      citizen_verified INTEGER,
      citizen_feedback TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
    CREATE INDEX IF NOT EXISTS idx_reports_ward ON reports(ward_id);
    CREATE INDEX IF NOT EXISTS idx_reports_category ON reports(category);
    CREATE INDEX IF NOT EXISTS idx_reports_created ON reports(created_at DESC);

    CREATE TABLE IF NOT EXISTS report_events (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      actor_id TEXT REFERENCES users(id),
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      metadata_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      report_id TEXT REFERENCES reports(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'in_app',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS report_upvotes (
      report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (report_id, user_id)
    );
  `);

  dbInstance = db;
  return db;
}
