import type { CivicReport } from '@/lib/api';
import type { WardRecord } from './gis';

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * 3600 * 1000).toISOString();
}

export const EXTRA_CITY_WARDS: WardRecord[] = [
  // Pune Municipal Corporation (PMC)
  { id: 'ward-pnq-01', code: 'PMC-W012', name: 'Koregaon Park', zone: 'Dhole Patil Zone', city: 'Pune', department_head: 'Neha Deshpande, IAS', center_lat: 18.5362, center_lng: 73.8939, radius_meters: 1450, population: 62000 },
  { id: 'ward-pnq-02', code: 'PMC-W031', name: 'Kothrud', zone: 'Kothrud Bavdhan Zone', city: 'Pune', department_head: 'Amol Kulkarni', center_lat: 18.5074, center_lng: 73.8077, radius_meters: 1650, population: 118000 },
  { id: 'ward-pnq-03', code: 'PMC-W008', name: 'Shivajinagar', zone: 'Central Zone', city: 'Pune', department_head: 'Prashant Bhosale', center_lat: 18.5314, center_lng: 73.8446, radius_meters: 1350, population: 74500 },
  { id: 'ward-pnq-04', code: 'PMC-W019', name: 'Viman Nagar', zone: 'Nagar Road Zone', city: 'Pune', department_head: 'Sneha Joshi', center_lat: 18.5679, center_lng: 73.9143, radius_meters: 1550, population: 95400 },
  // Indore Municipal Corporation (IMC)
  { id: 'ward-idr-01', code: 'IMC-W034', name: 'Vijay Nagar', zone: 'Zone 08', city: 'Indore', department_head: 'Siddharth Tiwari, IAS', center_lat: 22.7533, center_lng: 75.8937, radius_meters: 1550, population: 88200 },
  { id: 'ward-idr-02', code: 'IMC-W011', name: 'Rajwada Heritage', zone: 'Zone 03', city: 'Indore', department_head: 'Ritu Verma', center_lat: 22.7177, center_lng: 75.8545, radius_meters: 1300, population: 72100 },
  { id: 'ward-idr-03', code: 'IMC-W024', name: 'New Palasia', zone: 'Zone 10', city: 'Indore', department_head: 'Harish Solanki', center_lat: 22.7244, center_lng: 75.8839, radius_meters: 1400, population: 67900 },
  { id: 'ward-idr-04', code: 'IMC-W046', name: 'Bhawarkua', zone: 'Zone 13', city: 'Indore', department_head: 'Anjali Patidar', center_lat: 22.6926, center_lng: 75.8676, radius_meters: 1500, population: 81400 },
];

export const BENGALURU_CONTRACTOR_META: Record<
  string,
  { contractor_name: string; repair_cost_inr: number; warranty_days?: number; warranty_breach?: boolean; warranty_parent_code?: string }
> = {
  'rep-1002': { contractor_name: 'Namma Drain Engineering', repair_cost_inr: 48000 },
  'rep-1014': { contractor_name: 'Namma Drain Engineering', repair_cost_inr: 52000, warranty_days: 180 },
  'rep-1001': { contractor_name: 'Kaveri Asphalt Works', repair_cost_inr: 84000, warranty_days: 180, warranty_breach: true, warranty_parent_code: 'CP-2026-0984' },
  'rep-1007': { contractor_name: 'Deccan Infra Services', repair_cost_inr: 65000 },
  'rep-1012': { contractor_name: 'Kaveri Asphalt Works', repair_cost_inr: 115000 },
  'rep-1006': { contractor_name: 'Namma Drain Engineering', repair_cost_inr: 39000 },
  'rep-1003': { contractor_name: 'GreenCity Sanitation Co.', repair_cost_inr: 24000 },
  'rep-1008': { contractor_name: 'MetroGrid Electricals', repair_cost_inr: 31500 },
  'rep-1004': { contractor_name: 'Deccan Infra Services', repair_cost_inr: 72000 },
  'rep-1013': { contractor_name: 'GreenCity Sanitation Co.', repair_cost_inr: 29000 },
  'rep-1005': { contractor_name: 'GreenCity Sanitation Co.', repair_cost_inr: 21000, warranty_days: 90 },
  'rep-1011': { contractor_name: 'MetroGrid Electricals', repair_cost_inr: 18500 },
  'rep-1009': { contractor_name: 'Kaveri Asphalt Works', repair_cost_inr: 64000, warranty_days: 180 },
  'rep-1010': { contractor_name: 'Deccan Infra Services', repair_cost_inr: 46000, warranty_days: 180 },
};

export function createExtraCityReports(): CivicReport[] {
  return [
    // PUNE REPORTS
    {
      id: 'rep-pnq-2001', ticket_code: 'CP-PMC-2001', city: 'Pune',
      title: 'Repeat pothole crater on resurfaced Paud Road lane',
      description: 'Asphalt patched 42 days ago broke open again after evening rains; contractor warranty hold triggered automatically.',
      category: 'pothole', severity: 'critical', urgency_score: 92.5, is_urgent: true, status: 'in_progress',
      department: 'Roads & Traffic Dept (PMC)', ward_id: 'ward-pnq-02', ward_name: 'Kothrud', ward_zone: 'Kothrud Bavdhan Zone',
      address: 'Paud Road near Vanaz Corner, Kothrud', lat: 18.5082, lng: 73.8065,
      image_url: '/uploads/seed/pothole_before.png', after_image_url: null,
      ai_analysis: { engine: 'gemini-3.5-flash-lite-vision', category: 'pothole', category_label: 'Pothole / Road Damage', confidence: 0.95, severity: 'critical', urgency_score: 92.5, is_urgent: true, department: 'Roads & Traffic Dept (PMC)', recommended_sla_hours: 12, hazards: ['Warranty breach within 180d SLA', 'Two-wheeler braking hazard'] },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-1', assigned_worker_name: 'Vikram Nair (Roads)',
      upvotes: 19, contractor_name: 'Sahyadri Civil Corp', repair_cost_inr: 78000, warranty_days: 180, warranty_breach: true, warranty_parent_code: 'CP-PMC-1910',
      sla_deadline: hoursFromNow(8), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(4), updated_at: hoursAgo(1),
    },
    {
      id: 'rep-pnq-2002', ticket_code: 'CP-PMC-2002', city: 'Pune',
      title: 'Choked stormwater drain near Karve Statue Chowk',
      description: 'Culvert mouth blocked by construction silt 300 m from Paud Road cluster.',
      category: 'drainage_blockage', severity: 'high', urgency_score: 83.5, is_urgent: false, status: 'assigned',
      department: 'Stormwater & Drainage (PMC)', ward_id: 'ward-pnq-02', ward_name: 'Kothrud', ward_zone: 'Kothrud Bavdhan Zone',
      address: 'Karve Road, Kothrud', lat: 18.5068, lng: 73.8091,
      image_url: '/uploads/seed/drainage_before.png', after_image_url: null,
      ai_analysis: { engine: 'gemini-3.5-flash-lite-vision', category: 'drainage_blockage', category_label: 'Drainage Blockage', confidence: 0.91, severity: 'high', urgency_score: 83.5, is_urgent: false, department: 'Stormwater & Drainage (PMC)', recommended_sla_hours: 24 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-2', assigned_worker_name: 'Priya Menon (Sanitation)',
      upvotes: 14, contractor_name: 'Deccan Drain Works', repair_cost_inr: 34000, warranty_days: 180, warranty_breach: false,
      sla_deadline: hoursFromNow(16), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(6), updated_at: hoursAgo(2),
    },
    {
      id: 'rep-pnq-2003', ticket_code: 'CP-PMC-2003', city: 'Pune',
      title: 'Uncovered chamber cover outside Koregaon Park Lane 7',
      description: 'Missing storm chamber grate near pedestrian crossing.',
      category: 'open_manhole', severity: 'critical', urgency_score: 94.0, is_urgent: true, status: 'triaged',
      department: 'Stormwater & Drainage (PMC)', ward_id: 'ward-pnq-01', ward_name: 'Koregaon Park', ward_zone: 'Dhole Patil Zone',
      address: 'Lane 7, Koregaon Park, Pune', lat: 18.5368, lng: 73.8951,
      image_url: '/uploads/seed/manhole_before.png', after_image_url: null,
      ai_analysis: { engine: 'gemini-3.5-flash-lite-vision', category: 'open_manhole', category_label: 'Open Manhole', confidence: 0.96, severity: 'critical', urgency_score: 94.0, is_urgent: true, department: 'Stormwater & Drainage (PMC)', recommended_sla_hours: 6 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: null, assigned_worker_name: null,
      upvotes: 22, contractor_name: 'Deccan Drain Works', repair_cost_inr: 45000,
      sla_deadline: hoursFromNow(6), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(3), updated_at: hoursAgo(2),
    },
    {
      id: 'rep-pnq-2004', ticket_code: 'CP-PMC-2004', city: 'Pune',
      title: 'Dark pedestrian stretch outside Symbiosis Campus gate',
      description: 'Four LED poles tripping continuously after midnight.',
      category: 'broken_streetlight', severity: 'medium', urgency_score: 68.0, is_urgent: false, status: 'reported',
      department: 'Electrical Dept (PMC)', ward_id: 'ward-pnq-04', ward_name: 'Viman Nagar', ward_zone: 'Nagar Road Zone',
      address: 'Symbiosis Road, Viman Nagar', lat: 18.5665, lng: 73.9129,
      image_url: '/uploads/seed/streetlight_before.png', after_image_url: null,
      ai_analysis: { engine: 'gemini-3.5-flash-lite-vision', category: 'broken_streetlight', category_label: 'Broken Streetlight', confidence: 0.89, severity: 'medium', urgency_score: 68.0, is_urgent: false, department: 'Electrical Dept (PMC)', recommended_sla_hours: 48 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: null, assigned_worker_name: null,
      upvotes: 9, contractor_name: 'Sahyadri Civil Corp', repair_cost_inr: 22000,
      sla_deadline: hoursFromNow(36), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(11), updated_at: hoursAgo(11),
    },
    {
      id: 'rep-pnq-2005', ticket_code: 'CP-PMC-2005', city: 'Pune',
      title: 'JM Road resurfacing & trench patch verified clean',
      description: 'Micro-trenching cut patched and sealed smoothly near Shivajinagar.',
      category: 'pothole', severity: 'high', urgency_score: 82.0, is_urgent: false, status: 'verified_resolved',
      department: 'Roads & Traffic Dept (PMC)', ward_id: 'ward-pnq-03', ward_name: 'Shivajinagar', ward_zone: 'Central Zone',
      address: 'Jangli Maharaj Road, Shivajinagar', lat: 18.5299, lng: 73.8462,
      image_url: '/uploads/seed/pothole_before.png', after_image_url: '/uploads/seed/pothole_after.png',
      ai_analysis: { engine: 'gemini-3.5-flash-lite-vision', category: 'pothole', category_label: 'Pothole / Road Damage', confidence: 0.94, severity: 'high', urgency_score: 82.0, is_urgent: false, department: 'Roads & Traffic Dept (PMC)', recommended_sla_hours: 24 },
      verification_analysis: { engine: 'civicpulse-roi-verifier-v2', likely_resolved: true, verification_score: 91.8, visual_change_pct: 76.2, possible_duplicate_upload: false, verdict: 'Resurfaced lane verified flush with zero pooling.', checks: ['Smooth hot-mix patch', '180-day warranty active'] },
      reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-1', assigned_worker_name: 'Vikram Nair (Roads)',
      upvotes: 17, contractor_name: 'Sahyadri Civil Corp', repair_cost_inr: 61000, warranty_days: 180, warranty_expires_at: hoursFromNow(3900), warranty_breach: false,
      sla_deadline: hoursAgo(8), resolved_at: hoursAgo(10), citizen_verified: true, citizen_feedback: 'Clean night patch, zero traffic bottleneck this morning.', created_at: hoursAgo(32), updated_at: hoursAgo(9),
    },
    // INDORE REPORTS
    {
      id: 'rep-idr-3001', ticket_code: 'CP-IMC-3001', city: 'Indore',
      title: 'Pressurized Narmada supply line leak near Sayaji Square',
      description: 'Main feeder gasket spraying across Vijay Nagar service lane.',
      category: 'water_leakage', severity: 'critical', urgency_score: 91.0, is_urgent: true, status: 'assigned',
      department: 'PHE Water Wing (IMC)', ward_id: 'ward-idr-01', ward_name: 'Vijay Nagar', ward_zone: 'Zone 08',
      address: 'AB Road, Vijay Nagar Square', lat: 22.7521, lng: 75.8944,
      image_url: '/uploads/seed/water_before.png', after_image_url: null,
      ai_analysis: { engine: 'gemini-3.5-flash-lite-vision', category: 'water_leakage', category_label: 'Water Leakage', confidence: 0.94, severity: 'critical', urgency_score: 91.0, is_urgent: true, department: 'PHE Water Wing (IMC)', recommended_sla_hours: 8 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-1', assigned_worker_name: 'Vikram Nair (Roads)',
      upvotes: 21, contractor_name: 'Malwa Roadways Ltd.', repair_cost_inr: 54000,
      sla_deadline: hoursFromNow(7), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(4), updated_at: hoursAgo(2),
    },
    {
      id: 'rep-idr-3002', ticket_code: 'CP-IMC-3002', city: 'Indore',
      title: 'Broken footpath railing near Meghdoot Garden entrance',
      description: 'Damaged concrete kerb exposing steel bars along pedestrian walkway.',
      category: 'damaged_infrastructure', severity: 'high', urgency_score: 79.0, is_urgent: false, status: 'triaged',
      department: 'Civil Public Works (IMC)', ward_id: 'ward-idr-01', ward_name: 'Vijay Nagar', ward_zone: 'Zone 08',
      address: 'Meghdoot Garden Service Road, Vijay Nagar', lat: 22.7544, lng: 75.8926,
      image_url: '/uploads/seed/infra_before.png', after_image_url: null,
      ai_analysis: { engine: 'gemini-3.5-flash-lite-vision', category: 'damaged_infrastructure', category_label: 'Damaged Infrastructure', confidence: 0.9, severity: 'high', urgency_score: 79.0, is_urgent: false, department: 'Civil Public Works (IMC)', recommended_sla_hours: 24 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: null, assigned_worker_name: null,
      upvotes: 12, contractor_name: 'Malwa Roadways Ltd.', repair_cost_inr: 41000,
      sla_deadline: hoursFromNow(20), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(7), updated_at: hoursAgo(5),
    },
    {
      id: 'rep-idr-3003', ticket_code: 'CP-IMC-3003', city: 'Indore',
      title: 'Repeat manhole frame crack on Bhawarkua Square',
      description: 'SFRC frame installed 55 days ago cracked under bus axle load; contractor warranty hold triggered.',
      category: 'open_manhole', severity: 'critical', urgency_score: 95.2, is_urgent: true, status: 'in_progress',
      department: 'Drainage Maintenance (IMC)', ward_id: 'ward-idr-04', ward_name: 'Bhawarkua', ward_zone: 'Zone 13',
      address: 'Bhawarkua Main Square, AB Road', lat: 22.6929, lng: 75.8671,
      image_url: '/uploads/seed/manhole_before.png', after_image_url: null,
      ai_analysis: { engine: 'gemini-3.5-flash-lite-vision', category: 'open_manhole', category_label: 'Open Manhole', confidence: 0.96, severity: 'critical', urgency_score: 95.2, is_urgent: true, department: 'Drainage Maintenance (IMC)', recommended_sla_hours: 6 },
      verification_analysis: null, reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-1', assigned_worker_name: 'Vikram Nair (Roads)',
      upvotes: 26, contractor_name: 'Central India Infra', repair_cost_inr: 69000, warranty_days: 180, warranty_breach: true, warranty_parent_code: 'CP-IMC-2890',
      sla_deadline: hoursFromNow(4), resolved_at: null, citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(5), updated_at: hoursAgo(1),
    },
    {
      id: 'rep-idr-3004', ticket_code: 'CP-IMC-3004', city: 'Indore',
      title: 'Overflowing market waste bin near Chappan Dukan',
      description: 'Cleared & washed down cleanly by IMC rapid sanitation van; ready for sign-off.',
      category: 'garbage_dump', severity: 'medium', urgency_score: 70.5, is_urgent: false, status: 'resolved_pending_verification',
      department: 'Swachh Indore Wing', ward_id: 'ward-idr-03', ward_name: 'New Palasia', ward_zone: 'Zone 10',
      address: 'Chappan Dukan Street, New Palasia', lat: 22.7248, lng: 75.8842,
      image_url: '/uploads/seed/garbage_before.png', after_image_url: '/uploads/seed/garbage_after.png',
      ai_analysis: { engine: 'gemini-3.5-flash-lite-vision', category: 'garbage_dump', category_label: 'Garbage Overflow', confidence: 0.92, severity: 'medium', urgency_score: 70.5, is_urgent: false, department: 'Swachh Indore Wing', recommended_sla_hours: 24 },
      verification_analysis: { engine: 'civicpulse-roi-verifier-v2', likely_resolved: true, verification_score: 90.3, visual_change_pct: 73.1, possible_duplicate_upload: false, verdict: 'Street bin emptied and pedestrian lane spotless.', checks: ['Waste completely removed', 'Sanitized pavement verified'] },
      reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-2', assigned_worker_name: 'Priya Menon (Sanitation)',
      upvotes: 11, contractor_name: 'Swachh Logistics', repair_cost_inr: 16500, warranty_days: 90,
      sla_deadline: hoursFromNow(10), resolved_at: hoursAgo(1), citizen_verified: null, citizen_feedback: null, created_at: hoursAgo(15), updated_at: hoursAgo(1),
    },
    {
      id: 'rep-idr-3005', ticket_code: 'CP-IMC-3005', city: 'Indore',
      title: 'Rajwada chowk water pipeline valve seal verified',
      description: 'Distribution flange replaced with zero water seepage on heritage square cobbles.',
      category: 'water_leakage', severity: 'high', urgency_score: 81.5, is_urgent: false, status: 'verified_resolved',
      department: 'PHE Water Wing (IMC)', ward_id: 'ward-idr-02', ward_name: 'Rajwada Heritage', ward_zone: 'Zone 03',
      address: 'Rajwada Palace Circle, Indore', lat: 22.7181, lng: 75.8548,
      image_url: '/uploads/seed/water_before.png', after_image_url: '/uploads/seed/water_after.png',
      ai_analysis: { engine: 'gemini-3.5-flash-lite-vision', category: 'water_leakage', category_label: 'Water Leakage', confidence: 0.93, severity: 'high', urgency_score: 81.5, is_urgent: false, department: 'PHE Water Wing (IMC)', recommended_sla_hours: 12 },
      verification_analysis: { engine: 'civicpulse-roi-verifier-v2', likely_resolved: true, verification_score: 93.4, visual_change_pct: 72.0, possible_duplicate_upload: false, verdict: 'Heritage chowk surface dry and valve sealed.', checks: ['Zero active spray', 'Cobble surface restored'] },
      reporter_id: 'usr-citizen-1', reporter_name: 'Aarav Sharma', assigned_worker_id: 'usr-field-1', assigned_worker_name: 'Vikram Nair (Roads)',
      upvotes: 15, contractor_name: 'Central India Infra', repair_cost_inr: 49000, warranty_days: 180, warranty_expires_at: hoursFromNow(4100), warranty_breach: false,
      sla_deadline: hoursAgo(12), resolved_at: hoursAgo(14), citizen_verified: true, citizen_feedback: 'Dry within 4 hours of filing. Fast work!', created_at: hoursAgo(36), updated_at: hoursAgo(12),
    },
  ];
}
