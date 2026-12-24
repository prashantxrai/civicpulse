import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { del, list, put } from '@vercel/blob';
import type { AppNotification, CivicReport, CrewLocationPing, ReportEvent } from '@/lib/api';
import { hashPassword, getJwtSecret, type StoredUser } from './auth';
import { computeImageEmbedding } from './ai';
import { buildWardPolygon, type WardRecord } from './gis';
import {
  isPostgresConfigured,
  readEncryptedStateFromPostgres,
  withPgTransactionLock,
  writeEncryptedStateToPostgres,
} from './pgStore';
import { sendWebPushToSubscriptions, type StoredPushSubscription } from './push';

export function getStorageDriverLabel(): string {
  if (isPostgresConfigured()) return 'postgresql-postgis';
  if (process.env.BLOB_READ_WRITE_TOKEN) return 'vercel-blob';
  return 'local-json';
}

export interface StoredReport extends CivicReport {
  embedding: number[];
}

export interface ContractorDispute {
  id: string;
  contractor_name: string;
  report_id: string;
  ticket_code: string;
  reason: string;
  evidence_note: string;
  claimed_amount_inr: number;
  status: 'pending_review' | 'upheld_freeze' | 'released';
  resolution_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface OnboardedTenant {
  tenant_id: string;
  city_name: string;
  municipal_body: string;
  state_name: string;
  subdomain: string;
  plan_tier: 'pilot' | 'metro' | 'state_grid';
  ward_count: number;
  sla_critical_hours: number;
  departments: string[];
  contact_email: string;
  cpgrams_state_code: string;
  created_at: string;
}

export interface CpgramsSyncRecord {
  id: string;
  report_id: string;
  ticket_code: string;
  cpgrams_reg_no: string;
  portal_name: string;
  ministry_dept: string;
  direction: 'outbound_push' | 'inbound_pull';
  sync_status: 'synced' | 'acknowledged' | 'closed_synced';
  synced_at: string;
}

export interface CivicPulseState {
  version: number;
  nextTicketNum: number;
  users: StoredUser[];
  wards: WardRecord[];
  reports: StoredReport[];
  events: ReportEvent[];
  notifications: AppNotification[];
  upvotes: Record<string, string[]>;
  pushSubscriptions: StoredPushSubscription[];
  crewLocations?: CrewLocationPing[];
  contractorDisputes?: ContractorDispute[];
  onboardedTenants?: OnboardedTenant[];
  cpgramsSyncLog?: CpgramsSyncRecord[];
}

const STATE_BLOB_PREFIX = 'civicpulse/state-v1';
const LOCAL_STATE_PATH = path.join(process.cwd(), '.civicpulse-state.json');

interface EncryptedEnvelope {
  alg: 'aes-256-gcm';
  iv: string;
  tag: string;
  data: string;
}

function deriveStateKey(): Buffer {
  return crypto.createHash('sha256').update(`civicpulse-state-v1:${getJwtSecret()}`).digest();
}

function encryptStatePayload(plaintext: string): string {
  const key = deriveStateKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const envelope: EncryptedEnvelope = {
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: encrypted.toString('base64'),
  };
  return JSON.stringify(envelope);
}

function decryptStatePayload(raw: string): { state: CivicPulseState | null; wasEncrypted: boolean } {
  const parsed = JSON.parse(raw) as Partial<EncryptedEnvelope & CivicPulseState>;
  if (parsed && parsed.alg === 'aes-256-gcm' && parsed.iv && parsed.tag && parsed.data) {
    const key = deriveStateKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(parsed.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(parsed.data, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    const state = JSON.parse(decrypted) as CivicPulseState;
    return { state, wasEncrypted: true };
  }
  if (parsed && Array.isArray(parsed.reports)) {
    return { state: parsed as CivicPulseState, wasEncrypted: false };
  }
  return { state: null, wasEncrypted: false };
}

let memoryCache: { state: CivicPulseState; loadedAt: number } | null = null;
let inflightLoad: Promise<CivicPulseState> | null = null;
let localMutex: Promise<unknown> = Promise.resolve();

function getCacheTtlMs(): number {
  return isPostgresConfigured() ? 2_500 : 10_000;
}

/**
 * Atomic read-modify-write helper protected by PostgreSQL advisory locks
 * (or local process mutex when DB is absent) so concurrent requests never clobber updates.
 */
export async function mutateState<T>(fn: (state: CivicPulseState) => Promise<T> | T): Promise<T> {
  const run = async (): Promise<T> => {
    const execute = async (): Promise<T> => {
      const state = await loadState(true);
      const result = await fn(state);
      await saveState(state);
      return result;
    };
    return isPostgresConfigured() ? withPgTransactionLock(execute) : execute();
  };

  const next = localMutex.then(run, run);
  localMutex = next.catch(() => undefined);
  return next;
}

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * 3600 * 1000).toISOString();
}

async function seedEmbeddingForImage(publicPath: string): Promise<number[]> {
  try {
    const filePath = path.join(process.cwd(), 'public', publicPath.replace(/^\//, ''));
    const buf = await fs.readFile(filePath);
    return computeImageEmbedding(buf);
  } catch {
    return computeImageEmbedding(Buffer.from(publicPath));
  }
}

async function createInitialState(): Promise<CivicPulseState> {
  const seedSecret = process.env.DEMO_SEED_PASSWORD?.trim() || 'CivicPulse@2026';
  const demoPass = hashPassword(seedSecret);

  const wards: WardRecord[] = [
    { id: 'ward-01', code: 'BLR-W080', name: 'Indiranagar', zone: 'East Zone', city: 'Bengaluru', department_head: 'Rajesh Kulkarni, IAS', center_lat: 12.9784, center_lng: 77.6408, radius_meters: 1450, population: 64200 },
    { id: 'ward-02', code: 'BLR-W151', name: 'Koramangala', zone: 'South Zone', city: 'Bengaluru', department_head: 'Meenakshi Rao, KAS', center_lat: 12.9352, center_lng: 77.6245, radius_meters: 1550, population: 78500 },
    { id: 'ward-03', code: 'BLR-W174', name: 'HSR Layout', zone: 'Bommanahalli Zone', city: 'Bengaluru', department_head: 'Suresh Gowda', center_lat: 12.9121, center_lng: 77.6446, radius_meters: 1650, population: 89100 },
    { id: 'ward-04', code: 'BLR-W083', name: 'Whitefield', zone: 'Mahadevapura Zone', city: 'Bengaluru', department_head: 'Kavitha Deshmukh', center_lat: 12.9698, center_lng: 77.7499, radius_meters: 1850, population: 112000 },
    { id: 'ward-05', code: 'BLR-W168', name: 'Jayanagar', zone: 'South Zone', city: 'Bengaluru', department_head: 'Ramesh Babu', center_lat: 12.925, center_lng: 77.5938, radius_meters: 1350, population: 61400 },
    { id: 'ward-06', code: 'BLR-W045', name: 'Malleshwaram', zone: 'West Zone', city: 'Bengaluru', department_head: 'Lakshmi Narayan', center_lat: 13.0031, center_lng: 77.5643, radius_meters: 1350, population: 58900 },
    { id: 'ward-07', code: 'BLR-W021', name: 'Hebbal', zone: 'Yelahanka Zone', city: 'Bengaluru', department_head: 'Prakash Shetty', center_lat: 13.0358, center_lng: 77.597, radius_meters: 1500, population: 73600 },
    { id: 'ward-08', code: 'BLR-W111', name: 'MG Road & CBD', zone: 'East Zone', city: 'Bengaluru', department_head: 'Anand Murthy', center_lat: 12.9756, center_lng: 77.6066, radius_meters: 1200, population: 42300 },
  ];

  const users: StoredUser[] = [
    { id: 'usr-citizen-1', name: 'Aarav Sharma', email: 'citizen@civicpulse.in', role: 'citizen', phone: '+91-98450-11223', department: null, ward_id: 'ward-01', civic_score: 340, password_hash: demoPass },
    { id: 'usr-auth-1', name: 'Rajesh Kulkarni, IAS', email: 'authority@civicpulse.in', role: 'authority', phone: '+91-80-2222-1001', department: 'BBMP Central Command', ward_id: 'ward-01', civic_score: 980, password_hash: demoPass },
    { id: 'usr-field-1', name: 'Vikram Nair (Roads)', email: 'field@civicpulse.in', role: 'field_worker', phone: '+91-98451-33445', department: 'Roads & Infrastructure (BBMP)', ward_id: 'ward-01', civic_score: 620, password_hash: demoPass },
    { id: 'usr-field-2', name: 'Priya Menon (Sanitation)', email: 'sanitation@civicpulse.in', role: 'field_worker', phone: '+91-98451-55667', department: 'Solid Waste Management', ward_id: 'ward-02', civic_score: 540, password_hash: demoPass },
    { id: 'usr-field-3', name: 'Deepak Verma (Electrical)', email: 'electrical@civicpulse.in', role: 'field_worker', phone: '+91-98451-77889', department: 'Electrical & Street Lighting', ward_id: 'ward-04', civic_score: 495, password_hash: demoPass },
  ];

  const rawReports: Array<Omit<StoredReport, 'embedding'>> = [
    {
      id: 'rep-1002', ticket_code: 'CP-2026-1002', title: 'Open uncovered manhole outside CMH Metro Gate B',
      description: 'Cast-iron manhole cover shattered by heavy truck overnight. Immediate fall hazard for pedestrians and school children walking to Indiranagar Metro.',
      category: 'open_manhole', severity: 'critical', urgency_score: 96.4, is_urgent: true, status: 'in_progress',
      department: 'Stormwater & Drainage Wing', ward_id: 'ward-01', ward_name: 'Indiranagar', ward_zone: 'East Zone',
      address: 'CMH Road, near Indiranagar Metro Gate B', lat: 12.9781, lng: 77.6384,
      image_url: '/uploads/seed/manhole_before.png', after_image_url: null,
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'open_manhole', category_label: 'Open Manhole', confidence: 0.96, severity: 'critical', urgency_score: 96.4, is_urgent: true, department: 'Stormwater & Drainage Wing', recommended_sla_hours: 6, hazards: ['Immediate pedestrian fall hazard', 'Zero nighttime reflective barrier'] },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-1', assigned_worker_name: 'Vikram Nair (Roads)',
      upvotes: 27, sla_deadline: hoursFromNow(5), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(3), updated_at: hoursAgo(1),
    },
    {
      id: 'rep-1014', ticket_code: 'CP-2026-1014', title: 'Manhole cover replaced on Hebbal Ring Road',
      description: 'Heavy-duty SFRC cover installed by stormwater crew; pending citizen visual verification.',
      category: 'open_manhole', severity: 'critical', urgency_score: 93.0, is_urgent: true, status: 'resolved_pending_verification',
      department: 'Stormwater & Drainage Wing', ward_id: 'ward-07', ward_name: 'Hebbal', ward_zone: 'Yelahanka Zone',
      address: 'Outer Ring Road Service Lane, Hebbal Flyover', lat: 13.0365, lng: 77.5964,
      image_url: '/uploads/seed/manhole_before.png', after_image_url: '/uploads/seed/manhole_after.png',
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'open_manhole', category_label: 'Open Manhole', confidence: 0.95, severity: 'critical', urgency_score: 93.0, is_urgent: true, department: 'Stormwater & Drainage Wing', recommended_sla_hours: 6 },
      verification_analysis: { engine: 'civicpulse-roi-verifier-v2', likely_resolved: true, verification_score: 91.2, visual_change_pct: 68.4, possible_duplicate_upload: false, verdict: 'New reinforced manhole cover clearly visible and flush with pavement.', checks: ['Open cavity no longer visible', 'Surrounding surface restored'] },
      reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-1', assigned_worker_name: 'Vikram Nair (Roads)',
      upvotes: 16, sla_deadline: hoursFromNow(4), resolved_at: hoursAgo(1), citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(16), updated_at: hoursAgo(1),
    },
    {
      id: 'rep-1001', ticket_code: 'CP-2026-1001', title: 'Deep water-filled pothole near 100 Feet Road signal',
      description: 'Large 2-foot wide pothole right before the Indiranagar 100ft Road pedestrian crossing. Two-wheelers are swerving dangerously during evening rush hour.',
      category: 'pothole', severity: 'critical', urgency_score: 91.5, is_urgent: true, status: 'assigned',
      department: 'Roads & Infrastructure (BBMP)', ward_id: 'ward-01', ward_name: 'Indiranagar', ward_zone: 'East Zone',
      address: '100 Feet Road & 12th Main Junction, Indiranagar', lat: 12.9789, lng: 77.6412,
      image_url: '/uploads/seed/pothole_before.png', after_image_url: null,
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'pothole', category_label: 'Pothole / Road Damage', confidence: 0.96, severity: 'critical', urgency_score: 91.5, is_urgent: true, department: 'Roads & Infrastructure (BBMP)', recommended_sla_hours: 12, hazards: ['Two-wheeler skid & fall risk', 'Water-obscured crater depth'] },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-1', assigned_worker_name: 'Vikram Nair (Roads)',
      upvotes: 19, sla_deadline: hoursFromNow(9), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(5), updated_at: hoursAgo(2),
    },
    {
      id: 'rep-1007', ticket_code: 'CP-2026-1007', title: 'Pressurized drinking water pipeline burst on 27th Main',
      description: 'BWSSB main line leaking continuously since 5 AM, flooding two lanes and wasting thousands of litres of potable water.',
      category: 'water_leakage', severity: 'critical', urgency_score: 88.5, is_urgent: true, status: 'triaged',
      department: 'Water Supply & BWSSB', ward_id: 'ward-03', ward_name: 'HSR Layout', ward_zone: 'Bommanahalli Zone',
      address: '27th Main Road, Sector 1, HSR Layout', lat: 12.9125, lng: 77.6442,
      image_url: '/uploads/seed/water_before.png', after_image_url: null,
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'water_leakage', category_label: 'Water Leakage', confidence: 0.93, severity: 'critical', urgency_score: 88.5, is_urgent: true, department: 'Water Supply & BWSSB', recommended_sla_hours: 8 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: null, assigned_worker_name: null,
      upvotes: 22, sla_deadline: hoursFromNow(8), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(4), updated_at: hoursAgo(3),
    },
    {
      id: 'rep-1012', ticket_code: 'CP-2026-1012', title: 'Severe carriageway craters on ITPL Main Road',
      description: 'Multiple interconnected potholes outside Graphyte India signal slowing BMTC buses to a crawl.',
      category: 'pothole', severity: 'critical', urgency_score: 87.0, is_urgent: true, status: 'reported',
      department: 'Roads & Infrastructure (BBMP)', ward_id: 'ward-04', ward_name: 'Whitefield', ward_zone: 'Mahadevapura Zone',
      address: 'ITPL Main Road near Hoodi Circle, Whitefield', lat: 12.9702, lng: 77.7488,
      image_url: '/uploads/seed/pothole_before.png', after_image_url: null,
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'pothole', category_label: 'Pothole / Road Damage', confidence: 0.94, severity: 'critical', urgency_score: 87.0, is_urgent: true, department: 'Roads & Infrastructure (BBMP)', recommended_sla_hours: 12 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: null, assigned_worker_name: null,
      upvotes: 31, sla_deadline: hoursFromNow(12), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(7), updated_at: hoursAgo(6),
    },
    {
      id: 'rep-1006', ticket_code: 'CP-2026-1006', title: 'Stormwater drain choked causing knee-deep waterlogging',
      description: 'Plastic silt completely blocked the Raja Kaluve inlet grate; every shower floods Sony World junction.',
      category: 'drainage_blockage', severity: 'high', urgency_score: 82.0, is_urgent: false, status: 'assigned',
      department: 'Stormwater & Drainage Wing', ward_id: 'ward-02', ward_name: 'Koramangala', ward_zone: 'South Zone',
      address: '80 Feet Road, Sony World Signal, Koramangala', lat: 12.9361, lng: 77.6251,
      image_url: '/uploads/seed/drainage_before.png', after_image_url: null,
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'drainage_blockage', category_label: 'Drainage Blockage', confidence: 0.91, severity: 'high', urgency_score: 82.0, is_urgent: false, department: 'Stormwater & Drainage Wing', recommended_sla_hours: 18 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-2', assigned_worker_name: 'Priya Menon (Sanitation)',
      upvotes: 14, sla_deadline: hoursFromNow(14), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(6), updated_at: hoursAgo(3),
    },
    {
      id: 'rep-1003', ticket_code: 'CP-2026-1003', title: 'Overflowing community garbage blackspot on 80ft Road',
      description: 'Uncollected mixed waste spilling onto footpath for 3 days near Indiranagar BDA complex.',
      category: 'garbage_dump', severity: 'high', urgency_score: 79.5, is_urgent: false, status: 'assigned',
      department: 'Solid Waste Management', ward_id: 'ward-01', ward_name: 'Indiranagar', ward_zone: 'East Zone',
      address: '80 Feet Road near BDA Complex, Indiranagar', lat: 12.9766, lng: 77.6422,
      image_url: '/uploads/seed/garbage_before.png', after_image_url: null,
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'garbage_dump', category_label: 'Garbage Overflow', confidence: 0.92, severity: 'high', urgency_score: 79.5, is_urgent: false, department: 'Solid Waste Management', recommended_sla_hours: 24 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-2', assigned_worker_name: 'Priya Menon (Sanitation)',
      upvotes: 15, sla_deadline: hoursFromNow(16), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(9), updated_at: hoursAgo(4),
    },
    {
      id: 'rep-1008', ticket_code: 'CP-2026-1008', title: 'Broken LED streetlights along 19th Main pedestrian stretch',
      description: 'Six consecutive streetlight poles dark for a week near Agara Lake walkway.',
      category: 'broken_streetlight', severity: 'high', urgency_score: 76.0, is_urgent: false, status: 'in_progress',
      department: 'Electrical & Street Lighting', ward_id: 'ward-03', ward_name: 'HSR Layout', ward_zone: 'Bommanahalli Zone',
      address: '19th Main Road, Sector 2, HSR Layout', lat: 12.9114, lng: 77.6461,
      image_url: '/uploads/seed/streetlight_before.png', after_image_url: null,
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'broken_streetlight', category_label: 'Broken Streetlight', confidence: 0.9, severity: 'high', urgency_score: 76.0, is_urgent: false, department: 'Electrical & Street Lighting', recommended_sla_hours: 24 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-3', assigned_worker_name: 'Deepak Verma (Electrical)',
      upvotes: 11, sla_deadline: hoursFromNow(18), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(11), updated_at: hoursAgo(2),
    },
    {
      id: 'rep-1004', ticket_code: 'CP-2026-1004', title: 'Collapsed concrete footpath slabs near Forum Mall',
      description: 'Broken drain slabs exposing jagged rebar along the busy Koramangala pedestrian walkway.',
      category: 'damaged_infrastructure', severity: 'high', urgency_score: 74.5, is_urgent: false, status: 'triaged',
      department: 'Civil & Public Works', ward_id: 'ward-02', ward_name: 'Koramangala', ward_zone: 'South Zone',
      address: 'Hosur Road Service Lane, Koramangala 7th Block', lat: 12.9344, lng: 77.6231,
      image_url: '/uploads/seed/infra_before.png', after_image_url: null,
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'damaged_infrastructure', category_label: 'Damaged Infrastructure', confidence: 0.88, severity: 'high', urgency_score: 74.5, is_urgent: false, department: 'Civil & Public Works', recommended_sla_hours: 24 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: null, assigned_worker_name: null,
      upvotes: 9, sla_deadline: hoursFromNow(22), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(13), updated_at: hoursAgo(10),
    },
    {
      id: 'rep-1013', ticket_code: 'CP-2026-1013', title: 'Illegal construction debris dumped on Varthur Lake shoulder',
      description: 'Tipper trucks dumped demolition concrete overnight blocking the cycle lane and storm channel.',
      category: 'illegal_dumping', severity: 'high', urgency_score: 73.0, is_urgent: false, status: 'reported',
      department: 'Solid Waste Enforcement', ward_id: 'ward-04', ward_name: 'Whitefield', ward_zone: 'Mahadevapura Zone',
      address: 'Whitefield Main Road near Varthur Kodi', lat: 12.9685, lng: 77.7514,
      image_url: '/uploads/seed/dumping_before.png', after_image_url: null,
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'illegal_dumping', category_label: 'Illegal Dumping', confidence: 0.89, severity: 'high', urgency_score: 73.0, is_urgent: false, department: 'Solid Waste Enforcement', recommended_sla_hours: 24 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: null, assigned_worker_name: null,
      upvotes: 13, sla_deadline: hoursFromNow(24), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(14), updated_at: hoursAgo(12),
    },
    {
      id: 'rep-1005', ticket_code: 'CP-2026-1005', title: 'Garbage overflow behind Jayanagar 4th Block Market',
      description: 'Market vegetable waste overflowing compactor bin; cleared by morning crew, awaiting verification.',
      category: 'garbage_dump', severity: 'high', urgency_score: 71.0, is_urgent: false, status: 'resolved_pending_verification',
      department: 'Solid Waste Management', ward_id: 'ward-05', ward_name: 'Jayanagar', ward_zone: 'South Zone',
      address: '11th Main, Jayanagar 4th Block Shopping Complex', lat: 12.9254, lng: 77.5931,
      image_url: '/uploads/seed/garbage_before.png', after_image_url: '/uploads/seed/garbage_after.png',
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'garbage_dump', category_label: 'Garbage Overflow', confidence: 0.91, severity: 'high', urgency_score: 71.0, is_urgent: false, department: 'Solid Waste Management', recommended_sla_hours: 24 },
      verification_analysis: { engine: 'civicpulse-roi-verifier-v2', likely_resolved: true, verification_score: 88.5, visual_change_pct: 71.2, possible_duplicate_upload: false, verdict: 'Waste heap cleared and street swept clean.', checks: ['Organic waste piles removed', 'Pavement clear for pedestrians'] },
      reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-2', assigned_worker_name: 'Priya Menon (Sanitation)',
      upvotes: 8, sla_deadline: hoursFromNow(12), resolved_at: hoursAgo(2), citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(20), updated_at: hoursAgo(2),
    },
    {
      id: 'rep-1011', ticket_code: 'CP-2026-1011', title: 'Flickering streetlight pole near Koramangala 4th Block Park',
      description: 'LED fixture cycling off every 20 seconds at pedestrian zebra crossing.',
      category: 'broken_streetlight', severity: 'medium', urgency_score: 62.5, is_urgent: false, status: 'reported',
      department: 'Electrical & Street Lighting', ward_id: 'ward-02', ward_name: 'Koramangala', ward_zone: 'South Zone',
      address: '4th Block Park East Gate, Koramangala', lat: 12.9339, lng: 77.6263,
      image_url: '/uploads/seed/streetlight_before.png', after_image_url: null,
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'broken_streetlight', category_label: 'Broken Streetlight', confidence: 0.86, severity: 'medium', urgency_score: 62.5, is_urgent: false, department: 'Electrical & Street Lighting', recommended_sla_hours: 48 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: null, assigned_worker_name: null,
      upvotes: 6, sla_deadline: hoursFromNow(36), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(18), updated_at: hoursAgo(18),
    },
    {
      id: 'rep-1009', ticket_code: 'CP-2026-1009', title: 'Asphalt resurfacing completed on Sampige Road',
      description: 'Deep pothole near Malleshwaram 8th Cross hot-mix patched and rolled flush with carriageway.',
      category: 'pothole', severity: 'high', urgency_score: 84.0, is_urgent: false, status: 'verified_resolved',
      department: 'Roads & Infrastructure (BBMP)', ward_id: 'ward-06', ward_name: 'Malleshwaram', ward_zone: 'West Zone',
      address: 'Sampige Road, 8th Cross, Malleshwaram', lat: 13.0036, lng: 77.5649,
      image_url: '/uploads/seed/pothole_before.png', after_image_url: '/uploads/seed/pothole_after.png',
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'pothole', category_label: 'Pothole / Road Damage', confidence: 0.94, severity: 'high', urgency_score: 84.0, is_urgent: false, department: 'Roads & Infrastructure (BBMP)', recommended_sla_hours: 24 },
      verification_analysis: { engine: 'civicpulse-roi-verifier-v2', likely_resolved: true, verification_score: 89.4, visual_change_pct: 74.6, possible_duplicate_upload: false, verdict: 'Fresh asphalt layer verified; surface pothole completely eliminated.', checks: ['Uniform dark asphalt texture restored', 'Water pooling eliminated'] },
      reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-1', assigned_worker_name: 'Vikram Nair (Roads)',
      upvotes: 24, sla_deadline: hoursAgo(10), resolved_at: hoursAgo(14), citizen_verified: true, citizen_feedback: 'Smoothly resurfaced and dry even after last night rain. Thank you!', created_at: hoursAgo(38), updated_at: hoursAgo(12),
    },
    {
      id: 'rep-1010', ticket_code: 'CP-2026-1010', title: 'BWSSB valve leak repaired near Trinity Circle',
      description: 'Main distribution flange gasket replaced and road surface cleaned by rapid response crew.',
      category: 'water_leakage', severity: 'high', urgency_score: 80.5, is_urgent: false, status: 'verified_resolved',
      department: 'Water Supply & BWSSB', ward_id: 'ward-08', ward_name: 'MG Road & CBD', ward_zone: 'East Zone',
      address: 'MG Road near Trinity Metro Station', lat: 12.9749, lng: 77.6075,
      image_url: '/uploads/seed/water_before.png', after_image_url: '/uploads/seed/water_after.png',
      ai_analysis: { engine: 'civicpulse-edge-cv-v2', category: 'water_leakage', category_label: 'Water Leakage', confidence: 0.92, severity: 'high', urgency_score: 80.5, is_urgent: false, department: 'Water Supply & BWSSB', recommended_sla_hours: 12 },
      verification_analysis: { engine: 'civicpulse-roi-verifier-v2', likely_resolved: true, verification_score: 92.1, visual_change_pct: 69.8, possible_duplicate_upload: false, verdict: 'Standing water and active spray eliminated; roadway dry.', checks: ['No active water flow visible', 'Carriageway surface clear'] },
      reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-1', assigned_worker_name: 'Vikram Nair (Roads)',
      upvotes: 18, sla_deadline: hoursAgo(18), resolved_at: hoursAgo(22), citizen_verified: true, citizen_feedback: 'Leak stopped within 6 hours. Great response.', created_at: hoursAgo(44), updated_at: hoursAgo(20),
    },
  ];

  const reports: StoredReport[] = await Promise.all(
    rawReports.map(async (r) => ({
      ...r,
      embedding: await seedEmbeddingForImage(r.image_url || r.id),
    }))
  );

  const events: ReportEvent[] = [
    { id: 'evt-1', report_id: 'rep-1002', actor_id: 'usr-citizen-1', actor_name: 'Aarav Sharma', actor_role: 'citizen', event_type: 'created', message: 'Reported open manhole with GPS coordinates & live street photo.', created_at: hoursAgo(3) },
    { id: 'evt-2', report_id: 'rep-1002', actor_id: 'usr-auth-1', actor_name: 'Rajesh Kulkarni, IAS', actor_role: 'authority', event_type: 'assigned', message: 'Fast-tracked critical SLA (6h) and dispatched Vikram Nair (Roads).', created_at: hoursAgo(2) },
    { id: 'evt-3', report_id: 'rep-1009', actor_id: 'usr-field-1', actor_name: 'Vikram Nair (Roads)', actor_role: 'field_worker', event_type: 'resolved', message: 'Uploaded post-resurfacing photo. AI verifier scored 89.4/100.', created_at: hoursAgo(14) },
    { id: 'evt-4', report_id: 'rep-1009', actor_id: 'usr-citizen-1', actor_name: 'Aarav Sharma', actor_role: 'citizen', event_type: 'verified', message: 'Citizen confirmed fix: "Smoothly resurfaced and dry even after last night rain."', created_at: hoursAgo(12) },
  ];

  const notifications: AppNotification[] = [
    { id: 'notif-1', user_id: 'usr-auth-1', report_id: 'rep-1002', title: 'Critical Hazard Alert · Indiranagar', body: 'CP-2026-1002 scored 96.4/100 urgency (Open Manhole near CMH Metro Gate B).', is_read: false, created_at: hoursAgo(2) },
    { id: 'notif-2', user_id: 'usr-citizen-1', report_id: 'rep-1014', title: 'Verify Repair · CP-2026-1014', body: 'Field crew replaced the Hebbal Ring Road manhole cover. Confirm before/after photos.', is_read: false, created_at: hoursAgo(1) },
    { id: 'notif-3', user_id: 'usr-field-1', report_id: 'rep-1001', title: 'New Dispatch · CP-2026-1001', body: 'Assigned deep water-filled pothole near 100 Feet Road signal (12h SLA).', is_read: false, created_at: hoursAgo(2) },
  ];

  const baseState: CivicPulseState = {
    version: 1,
    nextTicketNum: 1015,
    users,
    wards,
    reports,
    events,
    notifications,
    upvotes: {},
    pushSubscriptions: [],
  };
  const { state: upgraded } = await ensureV2State(baseState);
  return upgraded;
}

async function ensureV2State(state: CivicPulseState): Promise<{ state: CivicPulseState; upgraded: boolean }> {
  if ((state.version ?? 1) >= 4 && Array.isArray(state.wards) && state.wards.length > 0 && state.wards[0].polygon) {
    return { state, upgraded: false };
  }
  const { BENGALURU_CONTRACTOR_META, createExtraCityReports, EXTRA_CITY_WARDS } = await import('./multiCitySeed');
  let upgraded = false;

  for (const ward of state.wards) {
    if (!ward.city) {
      ward.city = 'Bengaluru';
      upgraded = true;
    }
  }

  const wardIds = new Set(state.wards.map((w) => w.id));
  for (const extraWard of EXTRA_CITY_WARDS) {
    if (!wardIds.has(extraWard.id)) {
      state.wards.push({ ...extraWard });
      wardIds.add(extraWard.id);
      upgraded = true;
    }
  }

  for (const ward of state.wards) {
    if (!ward.polygon || ward.polygon.length < 3) {
      ward.polygon = buildWardPolygon(ward);
      upgraded = true;
    }
  }

  for (const report of state.reports) {
    if (!report.city) {
      const matchedWard = state.wards.find((w) => w.id === report.ward_id);
      report.city = matchedWard?.city || 'Bengaluru';
      upgraded = true;
    }
    const meta = BENGALURU_CONTRACTOR_META[report.id];
    if (meta) {
      if (!report.contractor_name) {
        report.contractor_name = meta.contractor_name;
        upgraded = true;
      }
      if (report.repair_cost_inr == null) {
        report.repair_cost_inr = meta.repair_cost_inr;
        upgraded = true;
      }
      if (meta.warranty_days && !report.warranty_days) {
        report.warranty_days = meta.warranty_days;
        if (report.status === 'verified_resolved' && !report.warranty_expires_at) {
          report.warranty_expires_at = hoursFromNow(meta.warranty_days * 24 - 18);
        }
        upgraded = true;
      }
      if (meta.warranty_breach && !report.warranty_breach) {
        report.warranty_breach = true;
        report.warranty_parent_code = meta.warranty_parent_code;
        upgraded = true;
      }
    }
  }

  const reportIds = new Set(state.reports.map((r) => r.id));
  for (const extra of createExtraCityReports()) {
    if (!reportIds.has(extra.id)) {
      const embedding = await seedEmbeddingForImage(extra.image_url || '/uploads/seed/pothole_before.png');
      state.reports.push({ ...extra, embedding });
      reportIds.add(extra.id);
      upgraded = true;
    }
  }

  if (state.nextTicketNum < 3020) {
    state.nextTicketNum = 3020;
    upgraded = true;
  }

  if (!Array.isArray(state.crewLocations) || state.crewLocations.length === 0) {
    state.crewLocations = [
      {
        worker_id: 'usr-field-1',
        worker_name: 'Vikram Nair (Roads)',
        department: 'Roads & Infrastructure (BBMP)',
        city: 'Bengaluru',
        lat: 12.9785,
        lng: 77.6395,
        speed_kmh: 24,
        heading_deg: 118,
        status: 'en_route',
        active_report_id: 'rep-1002',
        active_ticket_code: 'CP-2026-1002',
        distance_to_target_m: 145,
        eta_minutes: 3,
        updated_at: hoursAgo(0.1),
      },
      {
        worker_id: 'usr-field-2',
        worker_name: 'Priya Menon (Sanitation)',
        department: 'Solid Waste Management',
        city: 'Bengaluru',
        lat: 12.9357,
        lng: 77.6246,
        speed_kmh: 18,
        heading_deg: 64,
        status: 'on_site',
        active_report_id: 'rep-1006',
        active_ticket_code: 'CP-2026-1006',
        distance_to_target_m: 72,
        eta_minutes: 1,
        updated_at: hoursAgo(0.05),
      },
      {
        worker_id: 'usr-field-3',
        worker_name: 'Deepak Verma (Electrical)',
        department: 'Electrical & Street Lighting',
        city: 'Bengaluru',
        lat: 12.9119,
        lng: 77.6453,
        speed_kmh: 0,
        heading_deg: 210,
        status: 'on_site',
        active_report_id: 'rep-1008',
        active_ticket_code: 'CP-2026-1008',
        distance_to_target_m: 95,
        eta_minutes: 1,
        updated_at: hoursAgo(0.08),
      },
    ];
    upgraded = true;
  }

  if (!Array.isArray(state.contractorDisputes)) {
    state.contractorDisputes = [
      {
        id: 'disp-101',
        contractor_name: 'Kaveri Asphalt Works',
        report_id: 'rep-1001',
        ticket_code: 'CP-2026-1001',
        reason: 'Third-party BWSSB utility trenching cut across resurfaced lane after sign-off.',
        evidence_note: 'Submitted utility excavation permit #BWSSB-IND-442 & night supervisor timestamped photos.',
        claimed_amount_inr: 84000,
        status: 'pending_review',
        resolution_note: null,
        created_at: hoursAgo(2),
        updated_at: hoursAgo(2),
      },
    ];
    upgraded = true;
  }

  if (!Array.isArray(state.onboardedTenants)) {
    state.onboardedTenants = [
      {
        tenant_id: 'ten-blr',
        city_name: 'Bengaluru',
        municipal_body: 'Bruhat Bengaluru Mahanagara Palike (BBMP)',
        state_name: 'Karnataka',
        subdomain: 'bengaluru.civicpulse.in',
        plan_tier: 'metro',
        ward_count: 8,
        sla_critical_hours: 6,
        departments: ['Roads & Infrastructure (BBMP)', 'Stormwater & Drainage Wing', 'Water Supply & BWSSB', 'Solid Waste Management', 'Electrical & Street Lighting'],
        contact_email: 'commissioner@bbmp.gov.in',
        cpgrams_state_code: 'KAR-BBMP',
        created_at: hoursAgo(240),
      },
      {
        tenant_id: 'ten-pnq',
        city_name: 'Pune',
        municipal_body: 'Pune Municipal Corporation (PMC)',
        state_name: 'Maharashtra',
        subdomain: 'pune.civicpulse.in',
        plan_tier: 'metro',
        ward_count: 4,
        sla_critical_hours: 8,
        departments: ['Roads & Traffic Dept (PMC)', 'Stormwater & Drainage (PMC)', 'Electrical Dept (PMC)'],
        contact_email: 'commissioner@punecorporation.org',
        cpgrams_state_code: 'MAH-PMC',
        created_at: hoursAgo(180),
      },
      {
        tenant_id: 'ten-idr',
        city_name: 'Indore',
        municipal_body: 'Indore Municipal Corporation (IMC)',
        state_name: 'Madhya Pradesh',
        subdomain: 'indore.civicpulse.in',
        plan_tier: 'pilot',
        ward_count: 4,
        sla_critical_hours: 6,
        departments: ['PHE Water Wing (IMC)', 'Swachh Indore Wing', 'Drainage Maintenance (IMC)', 'Civil Public Works (IMC)'],
        contact_email: 'commissioner@imcindore.mp.gov.in',
        cpgrams_state_code: 'MP-IMC',
        created_at: hoursAgo(120),
      },
    ];
    upgraded = true;
  }

  if (!Array.isArray(state.cpgramsSyncLog)) {
    state.cpgramsSyncLog = [
      {
        id: 'cpg-1',
        report_id: 'rep-1002',
        ticket_code: 'CP-2026-1002',
        cpgrams_reg_no: 'GOVKA/E/2026/048192',
        portal_name: 'CPGRAMS / Janaspandana Karnataka',
        ministry_dept: 'Ministry of Housing & Urban Affairs · BBMP East',
        direction: 'outbound_push',
        sync_status: 'acknowledged',
        synced_at: hoursAgo(2.5),
      },
      {
        id: 'cpg-2',
        report_id: 'rep-pnq-2001',
        ticket_code: 'CP-PMC-2001',
        cpgrams_reg_no: 'GOVMH/E/2026/019844',
        portal_name: 'CPGRAMS / Aaple Sarkar Maharashtra',
        ministry_dept: 'Urban Development Dept · PMC Kothrud',
        direction: 'outbound_push',
        sync_status: 'synced',
        synced_at: hoursAgo(3.2),
      },
    ];
    upgraded = true;
  }

  if ((state.version ?? 1) < 3) {
    state.version = 3;
    upgraded = true;
  }

  if ((state.version ?? 1) < 4) {
    for (const report of state.reports) {
      if (report.id === 'rep-pnq-2001' && report.urgency_score < 94.8) {
        report.urgency_score = 94.8;
      }
      if (report.id === 'rep-idr-3001' && report.urgency_score < 95.8) {
        report.urgency_score = 95.8;
      }
    }
    state.version = 4;
    upgraded = true;
  }

  return { state, upgraded };
}

export async function loadState(forceRefresh = false): Promise<CivicPulseState> {
  if (!forceRefresh && memoryCache && Date.now() - memoryCache.loadedAt < getCacheTtlMs()) {
    return memoryCache.state;
  }

  if (!forceRefresh && inflightLoad) {
    return inflightLoad;
  }

  const promise = loadStateInternal().finally(() => {
    inflightLoad = null;
  });
  if (!forceRefresh) {
    inflightLoad = promise;
  }
  return promise;
}

async function safePersistSeed(state: CivicPulseState): Promise<CivicPulseState> {
  memoryCache = { state, loadedAt: Date.now() };
  try {
    await saveState(state);
  } catch (err) {
    console.warn('[CivicPulse Store] Non-fatal seed persist failure:', err instanceof Error ? err.message : String(err));
  }
  return state;
}

async function loadStateInternal(): Promise<CivicPulseState> {
  if (isPostgresConfigured()) {
    try {
      const pgRaw = await readEncryptedStateFromPostgres();
      if (pgRaw) {
        const { state: rawState, wasEncrypted } = decryptStatePayload(pgRaw);
        if (rawState && Array.isArray(rawState.reports)) {
          const { state, upgraded } = await ensureV2State(rawState);
          if (!wasEncrypted || upgraded) {
            return await safePersistSeed(state);
          }
          memoryCache = { state, loadedAt: Date.now() };
          return state;
        }
      }
    } catch {
      if (memoryCache) return memoryCache.state;
    }
    const seededPg = await createInitialState();
    return await safePersistSeed(seededPg);
  }

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const { blobs } = await list({ prefix: STATE_BLOB_PREFIX, limit: 25 });
      if (blobs.length > 0) {
        const sorted = [...blobs].sort((a, b) => {
          const aVer = a.pathname.startsWith(`${STATE_BLOB_PREFIX}/`) ? 1 : 0;
          const bVer = b.pathname.startsWith(`${STATE_BLOB_PREFIX}/`) ? 1 : 0;
          if (aVer !== bVer) return bVer - aVer;
          return b.pathname.localeCompare(a.pathname);
        });
        for (const candidate of sorted.slice(0, 3)) {
          try {
            const res = await fetch(candidate.url, {
              cache: 'no-store',
              headers: { 'Cache-Control': 'no-cache' },
              signal: AbortSignal.timeout(6000),
            });
            if (!res.ok) continue;
            const raw = await res.text();
            const { state: rawState, wasEncrypted } = decryptStatePayload(raw);
            if (rawState && Array.isArray(rawState.reports)) {
              const { state, upgraded } = await ensureV2State(rawState);
              if (!wasEncrypted || candidate.pathname === 'civicpulse/state-v1.json' || upgraded) {
                return await safePersistSeed(state);
              }
              memoryCache = { state, loadedAt: Date.now() };
              return state;
            }
          } catch {
            // Try next most recent snapshot before reseeding
          }
        }
      }
    } catch {
      if (memoryCache) return memoryCache.state;
    }

    if (memoryCache) return memoryCache.state;
    const seeded = await createInitialState();
    return await safePersistSeed(seeded);
  }

  try {
    const raw = await fs.readFile(LOCAL_STATE_PATH, 'utf8');
    const { state: rawState } = decryptStatePayload(raw);
    if (rawState && Array.isArray(rawState.reports)) {
      const { state, upgraded } = await ensureV2State(rawState);
      if (upgraded) {
        return await safePersistSeed(state);
      }
      memoryCache = { state, loadedAt: Date.now() };
      return state;
    }
  } catch {
    if (memoryCache) return memoryCache.state;
  }

  const seeded = await createInitialState();
  return await safePersistSeed(seeded);
}

export async function saveState(state: CivicPulseState): Promise<void> {
  memoryCache = { state, loadedAt: Date.now() };
  const serialized = JSON.stringify(state);

  if (isPostgresConfigured()) {
    const ok = await writeEncryptedStateToPostgres(encryptStatePayload(serialized), {
      users: state.users,
      wards: state.wards,
      reports: state.reports.map(stripEmbedding),
      events: state.events,
    });
    if (ok) return;
  }

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const encrypted = encryptStatePayload(serialized);
      const snapshotKey = `${STATE_BLOB_PREFIX}/${Date.now().toString().padStart(15, '0')}-${crypto.randomBytes(12).toString('hex')}.json`;
      const created = await put(snapshotKey, encrypted, {
        access: 'public',
        contentType: 'application/json',
        addRandomSuffix: false,
      });

      // Keep the 3 newest snapshots and only prune blobs older than 60s so concurrent instances never 404
      try {
        const { blobs } = await list({ prefix: STATE_BLOB_PREFIX, limit: 25 });
        const cutoff = Date.now() - 60_000;
        const stale = blobs
          .filter((b) => b.url !== created.url)
          .sort((a, b) => b.pathname.localeCompare(a.pathname))
          .slice(2)
          .filter((b) => new Date(b.uploadedAt).getTime() < cutoff);
        if (stale.length > 0) {
          await del(stale.map((b) => b.url));
        }
      } catch {
        // non-fatal cleanup
      }
      return;
    } catch (err) {
      console.warn(
        '[CivicPulse Store] Non-fatal Blob write fallback (warm memory cache preserved):',
        err instanceof Error ? err.message : String(err)
      );
      return;
    }
  }

  try {
    const encryptedLocal = encryptStatePayload(serialized);
    await fs.writeFile(LOCAL_STATE_PATH, encryptedLocal, { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    console.warn(
      '[CivicPulse Store] Non-fatal local state write fallback:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

export function stripEmbedding(report: StoredReport): CivicReport {
  const { embedding: _ignored, ...clean } = report;
  void _ignored;
  return clean;
}

export async function pushNotification(
  state: CivicPulseState,
  params: { user_id: string; report_id: string | null; title: string; body: string }
): Promise<void> {
  state.notifications.unshift({
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    user_id: params.user_id,
    report_id: params.report_id,
    title: params.title,
    body: params.body,
    is_read: false,
    created_at: new Date().toISOString(),
  });
  state.notifications = state.notifications.slice(0, 100);

  const userSubs = state.pushSubscriptions.filter((s) => s.user_id === params.user_id);
  if (userSubs.length > 0) {
    const expired = await sendWebPushToSubscriptions(userSubs, {
      title: params.title,
      body: params.body,
      url: params.report_id ? `/reports/${params.report_id}` : '/',
    });
    if (expired.length > 0) {
      state.pushSubscriptions = state.pushSubscriptions.filter(
        (s) => !expired.includes(s.endpoint)
      );
    }
  }
}
