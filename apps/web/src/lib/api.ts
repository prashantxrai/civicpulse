export const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

export type UserRole = 'citizen' | 'authority' | 'field_worker';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string | null;
  department?: string | null;
  ward_id?: string | null;
  civic_score: number;
  email_verified?: boolean;
  mfa_enabled?: boolean;
}

export interface WorkerSummary {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  department?: string | null;
  ward_id?: string | null;
  ward_name?: string | null;
  active_tasks: number;
}

export interface DuplicateMatch {
  report_id: string;
  ticket_code: string;
  title: string;
  category: string;
  status: string;
  distance_meters: number;
  visual_similarity: number;
  duplicate_score: number;
  same_category: boolean;
}

export interface AiAnalysis {
  engine?: string;
  category?: string;
  category_label?: string;
  confidence?: number;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  urgency_score?: number;
  is_urgent?: boolean;
  department?: string;
  recommended_sla_hours?: number;
  suggested_title?: string;
  summary?: string;
  hazards?: string[];
  reasoning?: string[];
  top_predictions?: Array<{ category: string; label: string; score: number }>;
  duplicates?: DuplicateMatch[];
}

export interface VerificationAnalysis {
  engine: string;
  likely_resolved: boolean;
  verification_score: number;
  visual_change_pct: number;
  possible_duplicate_upload: boolean;
  verdict: string;
  checks: string[];
}

export interface BoqLineItem {
  item: string;
  unit: string;
  quantity: number;
  unit_rate_inr: number;
  amount_inr: number;
}

export interface BoqEstimate {
  estimated_dimensions: string;
  labor_hours: number;
  crew_size: number;
  equipment: string;
  materials: BoqLineItem[];
  material_subtotal_inr: number;
  labor_cost_inr: number;
  total_estimate_inr: number;
  schedule_of_rates_ref: string;
}

export interface PhotoForensics {
  authentic: boolean;
  authenticity_score: number;
  format: string;
  byte_size: number;
  shannon_entropy: number;
  exif_present: boolean;
  exif_camera_make?: string | null;
  exif_gps_tag?: boolean;
  capture_channel: 'live_camera' | 'file_upload' | 'system_sensor' | 'seed_reference';
  recycled_match_ticket?: string | null;
  flags: string[];
  verdict: string;
}

export interface CivicReport {
  id: string;
  ticket_code: string;
  title: string;
  description: string;
  category: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  urgency_score: number;
  is_urgent: boolean;
  status:
    | 'reported'
    | 'triaged'
    | 'assigned'
    | 'in_progress'
    | 'resolved_pending_verification'
    | 'verified_resolved'
    | 'reopened';
  department: string;
  ward_id: string;
  ward_name: string;
  ward_zone: string;
  city?: string;
  address: string;
  lat: number;
  lng: number;
  image_url: string | null;
  after_image_url: string | null;
  ai_analysis: AiAnalysis;
  verification_analysis: VerificationAnalysis | null;
  reporter_id: string;
  reporter_name: string;
  assigned_worker_id: string | null;
  assigned_worker_name: string | null;
  upvotes: number;
  contractor_name?: string | null;
  repair_cost_inr?: number | null;
  warranty_days?: number;
  warranty_expires_at?: string | null;
  warranty_breach?: boolean;
  warranty_parent_code?: string | null;
  boq_estimate?: BoqEstimate | null;
  photo_forensics?: PhotoForensics | null;
  after_photo_forensics?: PhotoForensics | null;
  intake_channel?:
    | 'web'
    | 'voice'
    | 'batch_scan'
    | 'satellite_cv'
    | 'iot_sensor'
    | 'social_listening'
    | 'sms_basic'
    | 'cpgrams_sync';
  cpgrams_ref?: string | null;
  sla_deadline: string | null;
  resolved_at: string | null;
  citizen_verified: boolean | null;
  citizen_feedback: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReportEvent {
  id: string;
  report_id: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string;
  event_type: string;
  message: string;
  created_at: string;
  prev_hash?: string;
  event_hash?: string;
}

export interface Hotspot {
  cluster_id: string;
  center_lat: number;
  center_lng: number;
  radius_meters: number;
  issue_count: number;
  avg_urgency: number;
  max_severity: string;
  dominant_category: string;
  ward_id: string;
  ward_name: string;
  report_ids: string[];
  risk_level: 'elevated' | 'high' | 'critical';
}

export interface WardMetrics {
  id: string;
  code: string;
  name: string;
  zone: string;
  city: string;
  department_head: string;
  center_lat: number;
  center_lng: number;
  radius_meters: number;
  population: number;
  total_reports: number;
  open_reports: number;
  resolved_reports: number;
  urgent_reports: number;
  avg_open_urgency: number | null;
  polygon?: Array<[number, number]>;
}

export interface CrewLocationPing {
  worker_id: string;
  worker_name: string;
  department: string;
  city: string;
  lat: number;
  lng: number;
  speed_kmh: number;
  heading_deg: number;
  status: 'en_route' | 'on_site' | 'idle';
  active_report_id: string | null;
  active_ticket_code: string | null;
  distance_to_target_m: number | null;
  eta_minutes: number | null;
  updated_at: string;
}

export interface ContractorMetric {
  contractor_name: string;
  tickets_handled: number;
  verified_count: number;
  warranty_breaches: number;
  total_budget_inr: number;
  avg_verification_score: number | null;
  reliability_score?: number;
  bid_status?: 'approved' | 'watch' | 'bid_review_required';
}

export interface AnalyticsPayload {
  city?: string;
  cities_active?: number;
  summary: {
    total_reports: number;
    open_reports: number;
    verified_resolved: number;
    pending_verification: number;
    urgent_open: number;
    unassigned_queue: number;
    avg_urgency: number;
    hotspot_count: number;
    resolution_rate_pct: number;
  };
  roi?: {
    duplicates_prevented: number;
    truck_rolls_saved_inr: number;
    warranty_breaches: number;
    frozen_payouts_inr: number;
    sla_compliance_pct: number;
    audited_contract_value_inr: number;
  };
  contractors?: ContractorMetric[];
  by_category: Array<{ category: string; total: number; open: number; resolved: number }>;
  by_severity: Array<{ severity: string; count: number }>;
  by_department: Array<{ department: string; total: number; resolved: number; open: number }>;
  hotspots: Hotspot[];
  ai_engine: { reachable: boolean; gemini_vision_enabled?: boolean };
}

export interface AppNotification {
  id: string;
  user_id: string;
  report_id: string | null;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export function mediaUrl(pathOrUrl: string | null | undefined): string | null {
  if (!pathOrUrl) return null;
  const trimmed = pathOrUrl.trim();
  if (/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return `${API_BASE}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && parsed.hostname === 'localhost')) {
      return trimmed;
    }
  } catch {
    return null;
  }
  return null;
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('civicpulse_token');
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem('civicpulse_token', token);
  else window.localStorage.removeItem('civicpulse_token');
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const CATEGORY_LABELS: Record<string, string> = {
  pothole: 'Pothole / Road Damage',
  garbage_dump: 'Garbage Overflow',
  water_leakage: 'Water Leakage',
  broken_streetlight: 'Broken Streetlight',
  open_manhole: 'Open Manhole',
  illegal_dumping: 'Illegal Dumping',
  damaged_infrastructure: 'Damaged Infrastructure',
  drainage_blockage: 'Drainage Blockage',
};

export const STATUS_LABELS: Record<string, string> = {
  reported: 'Reported',
  triaged: 'AI Triaged',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  resolved_pending_verification: 'Awaiting Citizen Verification',
  verified_resolved: 'Verified Resolved',
  reopened: 'Reopened',
};

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
