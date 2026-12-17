export interface WardRecord {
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
}

export interface SpatialReport {
  id: string;
  ticket_code: string;
  title: string;
  category: string;
  severity: string;
  urgency_score: number;
  status: string;
  ward_id: string;
  lat: number;
  lng: number;
  embedding?: number[] | null;
}

export interface HotspotCluster {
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

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(1 - a, 0)));
}

export function assignWard(lat: number, lng: number, wards: WardRecord[]): WardRecord {
  let nearest = wards[0];
  let bestDist = Infinity;
  for (const ward of wards) {
    const d = haversineMeters(lat, lng, ward.center_lat, ward.center_lng);
    if (d < bestDist) {
      bestDist = d;
      nearest = ward;
    }
  }
  return nearest;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 1e-8 ? Math.max(-1, Math.min(1, dot / denom)) : 0;
}

const SEVERITY_RANK: Record<string, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

/**
 * Geographic DBSCAN clustering over open civic issues to detect municipal hotspots.
 * Mirrors PostGIS ST_ClusterDBSCAN(ST_Transform(geom, 3857), eps, minpoints).
 */
export function detectHotspots(
  reports: SpatialReport[],
  wardsById: Map<string, WardRecord>,
  epsMeters = 750,
  minPoints = 2
): HotspotCluster[] {
  const active = reports.filter((r) => r.status !== 'verified_resolved');
  const visited = new Set<number>();
  const clustered = new Set<number>();
  const clusters: number[][] = [];

  const regionQuery = (idx: number): number[] => {
    const out: number[] = [];
    const p = active[idx];
    for (let j = 0; j < active.length; j++) {
      if (haversineMeters(p.lat, p.lng, active[j].lat, active[j].lng) <= epsMeters) {
        out.push(j);
      }
    }
    return out;
  };

  for (let i = 0; i < active.length; i++) {
    if (visited.has(i)) continue;
    visited.add(i);
    const neighbors = regionQuery(i);
    if (neighbors.length < minPoints) continue;

    const cluster: number[] = [];
    const queue = [...neighbors];
    while (queue.length > 0) {
      const idx = queue.shift()!;
      if (!visited.has(idx)) {
        visited.add(idx);
        const sub = regionQuery(idx);
        if (sub.length >= minPoints) {
          for (const s of sub) {
            if (!queue.includes(s)) queue.push(s);
          }
        }
      }
      if (!clustered.has(idx)) {
        clustered.add(idx);
        cluster.push(idx);
      }
    }
    if (cluster.length >= minPoints) {
      clusters.push(cluster);
    }
  }

  return clusters
    .map((indices, idx) => {
      const members = indices.map((i) => active[i]);
      const centerLat = members.reduce((s, r) => s + r.lat, 0) / members.length;
      const centerLng = members.reduce((s, r) => s + r.lng, 0) / members.length;
      const maxDist = Math.max(
        220,
        ...members.map((r) => haversineMeters(centerLat, centerLng, r.lat, r.lng) + 120)
      );
      const avgUrgency =
        Math.round((members.reduce((s, r) => s + r.urgency_score, 0) / members.length) * 10) / 10;

      const catCounts = new Map<string, number>();
      const wardCounts = new Map<string, number>();
      let maxSev = 'low';
      for (const m of members) {
        catCounts.set(m.category, (catCounts.get(m.category) || 0) + 1);
        wardCounts.set(m.ward_id, (wardCounts.get(m.ward_id) || 0) + 1);
        if ((SEVERITY_RANK[m.severity] || 0) > (SEVERITY_RANK[maxSev] || 0)) {
          maxSev = m.severity;
        }
      }

      const dominantCategory = [...catCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];
      const dominantWardId = [...wardCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];
      const wardName = wardsById.get(dominantWardId)?.name || dominantWardId;

      const riskLevel: 'elevated' | 'high' | 'critical' =
        avgUrgency >= 80 || members.length >= 4 || maxSev === 'critical'
          ? 'critical'
          : avgUrgency >= 65 || members.length >= 3
            ? 'high'
            : 'elevated';

      return {
        cluster_id: `HS-${String(idx + 1).padStart(2, '0')}`,
        center_lat: Number(centerLat.toFixed(6)),
        center_lng: Number(centerLng.toFixed(6)),
        radius_meters: Math.round(maxDist),
        issue_count: members.length,
        avg_urgency: avgUrgency,
        max_severity: maxSev,
        dominant_category: dominantCategory,
        ward_id: dominantWardId,
        ward_name: wardName,
        report_ids: members.map((m) => m.id),
        risk_level: riskLevel,
      };
    })
    .sort((a, b) => b.issue_count * b.avg_urgency - a.issue_count * a.avg_urgency);
}
