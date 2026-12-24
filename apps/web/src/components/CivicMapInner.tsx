'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import {
  CATEGORY_LABELS,
  mediaUrl,
  STATUS_LABELS,
  type CivicReport,
  type CrewLocationPing,
  type Hotspot,
  type WardMetrics,
} from '@/lib/api';

export interface CivicMapProps {
  reports?: CivicReport[];
  hotspots?: Hotspot[];
  wards?: WardMetrics[];
  crewLocations?: CrewLocationPing[];
  routeWaypoints?: Array<[number, number]>;
  showHotspots?: boolean;
  showWards?: boolean;
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  roundedClass?: string;
  selectedReportId?: string | null;
  onSelectReport?: (report: CivicReport) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (/^[a-zA-Z0-9_-]+$/.test(s)) return s;
  return encodeURIComponent(s);
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#dc2626',
  high: '#ff4f00',
  medium: '#0284c7',
  low: '#475569',
};

export default function CivicMapInner({
  reports = [],
  hotspots = [],
  wards = [],
  crewLocations = [],
  routeWaypoints = [],
  showHotspots = true,
  showWards = false,
  center = [12.9615, 77.6387],
  zoom = 12,
  heightClass = 'h-[540px]',
  roundedClass = 'rounded-[22px] border border-slate-900/12',
  selectedReportId = null,
  onSelectReport,
  pickerMode = false,
  pickedCoords = null,
  onPickCoords,
}: CivicMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: false,
      scrollWheelZoom: false,
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      pickerMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prevCenterKeyRef = useRef<string>(`${center[0].toFixed(4)},${center[1].toFixed(4)},${zoom}`);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || pickerMode) return;
    const key = `${center[0].toFixed(4)},${center[1].toFixed(4)},${zoom}`;
    if (key === prevCenterKeyRef.current) return;
    prevCenterKeyRef.current = key;
    map.flyTo(center, zoom, { duration: 1.0 });
  }, [center, zoom, pickerMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickerMode || !onPickCoords) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      onPickCoords({
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [pickerMode, onPickCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickerMode || !pickedCoords) return;

    const pinIcon = L.divIcon({
      className: 'vg-pin-icon',
      html: `<div style="width:26px;height:26px;border-radius:9999px;background:#38bdf8;border:3px solid #ffffff;box-shadow:0 0 24px rgba(56,189,248,0.85);display:flex;align-items:center;justify-content:center;">
        <div style="width:7px;height:7px;border-radius:9999px;background:#070b14;"></div>
      </div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    if (pickerMarkerRef.current) {
      pickerMarkerRef.current.setLatLng([pickedCoords.lat, pickedCoords.lng]);
    } else {
      const m = L.marker([pickedCoords.lat, pickedCoords.lng], {
        icon: pinIcon,
        draggable: true,
      }).addTo(map);
      m.on('dragend', () => {
        const pos = m.getLatLng();
        onPickCoords?.({
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        });
      });
      pickerMarkerRef.current = m;
    }

    map.panTo([pickedCoords.lat, pickedCoords.lng], { animate: true });
  }, [pickerMode, pickedCoords, onPickCoords]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (showWards) {
      wards.forEach((w) => {
        const shape =
          Array.isArray(w.polygon) && w.polygon.length >= 3
            ? L.polygon(w.polygon, {
                color: '#0b2b26',
                weight: 1.8,
                dashArray: '6 4',
                fillColor: '#06b6d4',
                fillOpacity: 0.11,
              })
            : L.circle([w.center_lat, w.center_lng], {
                radius: w.radius_meters || 1500,
                color: '#0b2b26',
                weight: 1.5,
                dashArray: '5 5',
                fillColor: '#06b6d4',
                fillOpacity: 0.09,
              });
        shape.bindTooltip(
          `<div style="font-size:12px;"><strong>${escapeHtml(w.name)}</strong> (${escapeHtml(w.code)}) · GeoJSON Polygon<br/>${Number(w.open_reports) || 0} open, ${Number(w.resolved_reports) || 0} resolved</div>`,
          { sticky: true }
        );
        shape.addTo(group);
      });
    }

    if (routeWaypoints.length >= 2) {
      const polyline = L.polyline(routeWaypoints, {
        color: '#38bdf8',
        weight: 3.5,
        dashArray: '8 6',
        opacity: 0.9,
      });
      polyline.addTo(group);
    }

    if (crewLocations.length > 0) {
      crewLocations.forEach((crew) => {
        const crewIcon = L.divIcon({
          className: 'vg-crew-marker',
          html: `<div style="width:22px;height:22px;border-radius:7px;background:#0ea5e9;border:2px solid #ffffff;box-shadow:0 0 16px rgba(14,165,233,0.9);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:#04111d;">GPS</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        const crewMarker = L.marker([crew.lat, crew.lng], { icon: crewIcon });
        crewMarker.bindTooltip(
          `<div style="font-size:12px;line-height:1.4;"><strong>${escapeHtml(crew.worker_name)}</strong><br/>${escapeHtml(crew.department)} · ${escapeHtml(crew.status.replace('_', ' '))}${crew.active_ticket_code ? `<br/>Target: ${escapeHtml(crew.active_ticket_code)} (${Number(crew.eta_minutes) || 1}m ETA)` : ''}</div>`,
          { sticky: true }
        );
        crewMarker.addTo(group);
      });
    }

    if (showHotspots) {
      hotspots.forEach((hs) => {
        const color = hs.risk_level === 'critical' ? '#dc2626' : '#ff4f00';
        const ring = L.circle([hs.center_lat, hs.center_lng], {
          radius: Math.max(hs.radius_meters, 520),
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.14,
        });
        ring.bindTooltip(
          `<div style="font-size:12px;line-height:1.45;">
            <strong style="color:${color};">${escapeHtml(hs.cluster_id)} — ${escapeHtml(hs.ward_name)}</strong><br/>
            ${Number(hs.issue_count) || 0} clustered reports, avg urgency <strong>${Number(hs.avg_urgency) || 0}/100</strong>
          </div>`,
          { sticky: true }
        );
        ring.addTo(group);
      });
    }

    reports.forEach((r) => {
      const isResolved = r.status === 'verified_resolved';
      const color = isResolved ? '#059669' : SEVERITY_COLORS[r.severity] || '#0284c7';
      const isSelected = selectedReportId === r.id;
      const size = isSelected ? 22 : r.is_urgent && !isResolved ? 16 : 13;

      const icon = L.divIcon({
        className: 'vg-marker',
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:${isSelected ? '3px solid #0f172a' : '2.5px solid #ffffff'};box-shadow:0 3px 10px rgba(15,23,42,0.28);"></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([r.lat, r.lng], { icon });
      const imgSrc = mediaUrl(r.image_url);
      const safeTitle = escapeHtml(r.title);
      const safeTicket = escapeHtml(r.ticket_code);
      const safeWard = escapeHtml(r.ward_name);
      const safeCat = escapeHtml(CATEGORY_LABELS[r.category] || r.category);
      const safeStatus = escapeHtml(STATUS_LABELS[r.status] || r.status);
      const safeScore = Number(r.urgency_score) || 0;
      const safeImg = imgSrc ? escapeHtml(imgSrc) : null;
      const safeId = safeHref(r.id);

      const popupHtml = `
        <div style="width:260px;">
          ${safeImg ? `<img src="${safeImg}" alt="${safeTitle}" style="width:100%;height:112px;object-fit:cover;display:block;border-bottom:1px solid rgba(15,23,42,0.1);" />` : ''}
          <div style="padding:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
              <span style="font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;color:#0b2b26;">${safeTicket}</span>
              <span style="font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:700;color:${color};">${safeScore}/100</span>
            </div>
            <div style="font-size:13px;font-weight:700;color:#0f172a;line-height:1.35;margin-bottom:4px;">${safeTitle}</div>
            <div style="font-size:11px;color:#475569;margin-bottom:10px;">${safeCat}, ${safeWard}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(15,23,42,0.08);padding-top:9px;">
              <span style="font-size:11px;font-weight:500;color:#334155;">${safeStatus}</span>
              <a href="/reports/${safeId}" style="font-size:12px;font-weight:700;color:#ff4f00;text-decoration:none;">Inspect →</a>
            </div>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        onSelectReport?.(r);
      });
      marker.addTo(group);

      if (isSelected) {
        map.panTo([r.lat, r.lng], { animate: true });
      }
    });
  }, [reports, hotspots, wards, crewLocations, routeWaypoints, showHotspots, showWards, selectedReportId, onSelectReport]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden bg-[#e6efec] ${roundedClass} ${heightClass}`}
      aria-label="Interactive Bengaluru Civic Map"
    />
  );
}
