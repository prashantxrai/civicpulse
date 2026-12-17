-- CivicPulse Production Database Schema (PostgreSQL 16 + PostGIS 3.4 + pgvector)
-- Run on Supabase, Neon, RDS, or local Docker Postgres+PostGIS:
--   psql "$DATABASE_URL" -f db/postgres-postgis.sql

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
-- Optional: uncomment if pgvector is installed on your PostgreSQL host
-- CREATE EXTENSION IF NOT EXISTS vector;

CREATE TYPE user_role AS ENUM ('citizen', 'authority', 'field_worker');
CREATE TYPE issue_category AS ENUM (
  'pothole',
  'garbage_dump',
  'water_leakage',
  'broken_streetlight',
  'open_manhole',
  'illegal_dumping',
  'damaged_infrastructure',
  'drainage_blockage'
);
CREATE TYPE issue_severity AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE issue_status AS ENUM (
  'reported',
  'triaged',
  'assigned',
  'in_progress',
  'resolved_pending_verification',
  'verified_resolved',
  'reopened'
);

CREATE TABLE IF NOT EXISTS wards (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  zone TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Bengaluru',
  department_head TEXT NOT NULL,
  center GEOGRAPHY(POINT, 4326) NOT NULL,
  radius_meters DOUBLE PRECISION NOT NULL DEFAULT 1800,
  boundary GEOGRAPHY(POLYGON, 4326),
  population INTEGER NOT NULL DEFAULT 45000,
  sla_hours_critical INTEGER NOT NULL DEFAULT 12,
  sla_hours_high INTEGER NOT NULL DEFAULT 24,
  sla_hours_medium INTEGER NOT NULL DEFAULT 72,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wards_center_gist ON wards USING GIST (center);
CREATE INDEX IF NOT EXISTS idx_wards_boundary_gist ON wards USING GIST (boundary);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'citizen',
  phone TEXT,
  department TEXT,
  ward_id TEXT REFERENCES wards(id),
  fcm_token TEXT,
  civic_score INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category issue_category NOT NULL,
  severity issue_severity NOT NULL DEFAULT 'medium',
  urgency_score NUMERIC(5,2) NOT NULL DEFAULT 50.0,
  is_urgent BOOLEAN NOT NULL DEFAULT FALSE,
  status issue_status NOT NULL DEFAULT 'reported',
  department TEXT NOT NULL,
  ward_id TEXT REFERENCES wards(id),
  address TEXT NOT NULL,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  image_url TEXT,
  after_image_url TEXT,
  embedding JSONB, -- 64-dim normalized float vector (or vector(64) with pgvector)
  ai_analysis JSONB NOT NULL DEFAULT '{}'::jsonb,
  verification_analysis JSONB,
  reporter_id UUID NOT NULL REFERENCES users(id),
  assigned_worker_id UUID REFERENCES users(id),
  duplicate_of_id UUID REFERENCES reports(id),
  upvotes INTEGER NOT NULL DEFAULT 1,
  sla_deadline TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  citizen_verified BOOLEAN,
  citizen_feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_location_gist ON reports USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_reports_status_severity ON reports (status, severity);
CREATE INDEX IF NOT EXISTS idx_reports_ward ON reports (ward_id);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports (created_at DESC);

CREATE TABLE IF NOT EXISTS report_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id),
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  event_type TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_id UUID REFERENCES reports(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'in_app', -- in_app | fcm
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Spatial View: Real-time DBSCAN Hotspot Clusters (within 450m radius, min 2 open issues)
CREATE OR REPLACE VIEW v_civic_hotspots AS
WITH open_reports AS (
  SELECT
    id,
    category,
    severity,
    urgency_score,
    ward_id,
    location::geometry AS geom,
    ST_ClusterDBSCAN(ST_Transform(location::geometry, 3857), eps := 450, minpoints := 2)
      OVER () AS cluster_id
  FROM reports
  WHERE status NOT IN ('verified_resolved')
)
SELECT
  cluster_id,
  COUNT(*) AS issue_count,
  ROUND(AVG(urgency_score), 1) AS avg_urgency,
  ST_Y(ST_Centroid(ST_Collect(geom))) AS center_lat,
  ST_X(ST_Centroid(ST_Collect(geom))) AS center_lng,
  MODE() WITHIN GROUP (ORDER BY category) AS dominant_category,
  MODE() WITHIN GROUP (ORDER BY ward_id) AS ward_id
FROM open_reports
WHERE cluster_id IS NOT NULL
GROUP BY cluster_id;

-- Spatial Function: Find candidate duplicate reports within radius_m meters
CREATE OR REPLACE FUNCTION find_nearby_reports(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_radius_m DOUBLE PRECISION DEFAULT 150
)
RETURNS TABLE (
  report_id UUID,
  ticket_code TEXT,
  category issue_category,
  distance_m DOUBLE PRECISION,
  embedding JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    r.id,
    r.ticket_code,
    r.category,
    ST_Distance(r.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography) AS distance_m,
    r.embedding
  FROM reports r
  WHERE r.status NOT IN ('verified_resolved')
    AND ST_DWithin(
      r.location,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
      p_radius_m
    )
  ORDER BY distance_m ASC;
END;
$$ LANGUAGE plpgsql;
