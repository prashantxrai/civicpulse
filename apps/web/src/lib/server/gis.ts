import type { CivicReport, Hotspot } from '@/lib/api';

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
  polygon?: Array<[number, number]>;
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Generates an 8-vertex GeoJSON-compatible ward boundary polygon ([lat, lng][])
 * scaled accurately for latitude/longitude degree lengths around the ward centroid.
 */
export function buildWardPolygon(
  ward: Pick<WardRecord, 'id' | 'center_lat' | 'center_lng' | 'radius_meters'>
): Array<[number, number]> {
  const vertices = 8;
  const baseRadius = Math.max(700, ward.radius_meters || 1450);
  const cosLat = Math.max(0.25, Math.cos((ward.center_lat * Math.PI) / 180));
  const ring: Array<[number, number]> = [];

  for (let i = 0; i < vertices; i++) {
    const h = deterministicHash(`${ward.id}:v${i}`);
    const jitter = 0.84 + ((h % 33) / 100); // 0.84x .. 1.16x radius variation
    const rMeters = baseRadius * jitter;
    const angle = (i / vertices) * Math.PI * 2 + (((h >> 8) % 17) - 8) * 0.015;
    const dLat = (rMeters * Math.sin(angle)) / 111_320;
    const dLng = (rMeters * Math.cos(angle)) / (111_320 * cosLat);
    ring.push([
      Number((ward.center_lat + dLat).toFixed(6)),
      Number((ward.center_lng + dLng).toFixed(6)),
    ]);
  }
  return ring;
}

/**
 * Ray-casting point-in-polygon check for [lat, lng] coordinates against a ward ring.
 */
export function pointInPolygon(
  lat: number,
  lng: number,
  polygon: Array<[number, number]>
): boolean {
  if (!polygon || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const yi = polygon[i][0];
    const xi = polygon[i][1];
    const yj = polygon[j][0];
    const xj = polygon[j][1];

    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestWard(lat: number, lng: number, wards: WardRecord[]): WardRecord {
  const polygonMatches: Array<{ ward: WardRecord; dist: number }> = [];
  let best = wards[0];
  let bestDist = Infinity;

  for (const w of wards) {
    const d = haversineMeters(lat, lng, w.center_lat, w.center_lng);
    if (d < bestDist) {
      bestDist = d;
      best = w;
    }
    const ring = w.polygon && w.polygon.length >= 3 ? w.polygon : buildWardPolygon(w);
    if (pointInPolygon(lat, lng, ring)) {
      polygonMatches.push({ ward: w, dist: d });
    }
  }

  if (polygonMatches.length > 0) {
    polygonMatches.sort((a, b) => a.dist - b.dist);
    return polygonMatches[0].ward;
  }
  return best;
}

const SEVERITY_RANK: Record<string, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export function detectHotspots(
  reports: CivicReport[],
  epsMeters = 750,
  minPoints = 2
): Hotspot[] {
  const open = reports.filter((r) => r.status !== 'verified_resolved');
  const visited = new Set<number>();
  const clusters: CivicReport[][] = [];

  const regionQuery = (idx: number): number[] => {
    const p = open[idx];
    const neighbors: number[] = [];
    for (let j = 0; j < open.length; j++) {
      if (haversineMeters(p.lat, p.lng, open[j].lat, open[j].lng) <= epsMeters) {
        neighbors.push(j);
      }
    }
    return neighbors;
  };

  for (let i = 0; i < open.length; i++) {
    if (visited.has(i)) continue;
    visited.add(i);
    const neighbors = regionQuery(i);
    if (neighbors.length < minPoints) continue;

    const clusterIdx = new Set<number>(neighbors);
    const queue = [...neighbors];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (!visited.has(curr)) {
        visited.add(curr);
        const currNeighbors = regionQuery(curr);
        if (currNeighbors.length >= minPoints) {
          for (const n of currNeighbors) {
            if (!clusterIdx.has(n)) {
              clusterIdx.add(n);
              queue.push(n);
            }
          }
        }
      }
    }

    clusters.push([...clusterIdx].map((idx) => open[idx]));
  }

  return clusters
    .map((pts, idx) => {
      const centerLat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
      const centerLng = pts.reduce((s, p) => s + p.lng, 0) / pts.length;
      const maxSpread = Math.max(
        260,
        ...pts.map((p) => haversineMeters(centerLat, centerLng, p.lat, p.lng) + 120)
      );
      const avgUrgency = Number(
        (pts.reduce((s, p) => s + p.urgency_score, 0) / pts.length).toFixed(1)
      );

      let maxSeverity = 'low';
      const catCounts = new Map<string, number>();
      for (const p of pts) {
        if ((SEVERITY_RANK[p.severity] || 0) > (SEVERITY_RANK[maxSeverity] || 0)) {
          maxSeverity = p.severity;
        }
        catCounts.set(p.category, (catCounts.get(p.category) || 0) + 1);
      }

      const dominantCategory =
        [...catCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || pts[0].category;

      const riskLevel: Hotspot['risk_level'] =
        maxSeverity === 'critical' || avgUrgency >= 82
          ? 'critical'
          : maxSeverity === 'high' || avgUrgency >= 65
            ? 'high'
            : 'elevated';

      return {
        cluster_id: `hs-${idx + 1}`,
        center_lat: Number(centerLat.toFixed(6)),
        center_lng: Number(centerLng.toFixed(6)),
        radius_meters: Math.round(maxSpread),
        issue_count: pts.length,
        avg_urgency: avgUrgency,
        max_severity: maxSeverity,
        dominant_category: dominantCategory,
        ward_id: pts[0].ward_id,
        ward_name: pts[0].ward_name,
        report_ids: pts.map((p) => p.id),
        risk_level: riskLevel,
      };
    })
    .sort((a, b) => b.avg_urgency - a.avg_urgency);
}
