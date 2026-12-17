'use client';

import React, { useEffect, useState } from 'react';
import { CloudOff, RefreshCw } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export interface OfflineQueuedReport {
  id: string;
  title: string;
  description: string;
  category: string;
  severity: string;
  lat: number;
  lng: number;
  address: string;
  imageBlob?: Blob | null;
  imageName?: string;
  created_at: string;
}

const DB_NAME = 'civicpulse-offline-db';
const STORE_NAME = 'queue';
const FALLBACK_KEY = 'civicpulse_offline_queue';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineReport(
  item: Omit<OfflineQueuedReport, 'id' | 'created_at'>
): Promise<void> {
  if (typeof window === 'undefined') return;
  const record: OfflineQueuedReport = {
    ...item,
    id: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    created_at: new Date().toISOString(),
  };

  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const existing = getFallbackQueue();
    existing.push({ ...record, imageBlob: null });
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(existing));
  }

  window.dispatchEvent(new Event('civicpulse:queue-changed'));
}

function getFallbackQueue(): OfflineQueuedReport[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueuedReport[]) : [];
  } catch {
    return [];
  }
}

async function readAllQueued(): Promise<OfflineQueuedReport[]> {
  const fromFallback = getFallbackQueue();
  try {
    const db = await openOfflineDb();
    const fromIdb = await new Promise<OfflineQueuedReport[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineQueuedReport[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return [...fromIdb, ...fromFallback];
  } catch {
    return fromFallback;
  }
}

async function removeQueuedItem(id: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
  const fb = getFallbackQueue().filter((item) => item.id !== id);
  window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(fb));
}

export function PwaManager() {
  const [offline, setOffline] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const syncQueue = async () => {
      if (!navigator.onLine) return;
      const items = await readAllQueued();
      if (items.length === 0) return;
      setSyncing(true);
      for (const item of items) {
        try {
          const fd = new FormData();
          fd.append('title', item.title);
          fd.append('description', item.description);
          fd.append('category', item.category);
          fd.append('severity', item.severity);
          fd.append('lat', String(item.lat));
          fd.append('lng', String(item.lng));
          fd.append('address', item.address);
          if (item.imageBlob) {
            fd.append('image', item.imageBlob, item.imageName || 'offline-capture.jpg');
          }
          await apiFetch('/api/reports', { method: 'POST', body: fd });
          await removeQueuedItem(item.id);
        } catch {
          // Leave failed item in queue to retry later
        }
      }
      const remaining = await readAllQueued();
      setQueuedCount(remaining.length);
      setSyncing(false);
    };

    const refreshStatus = async () => {
      setOffline(!navigator.onLine);
      const items = await readAllQueued();
      setQueuedCount(items.length);
      if (navigator.onLine && items.length > 0) {
        void syncQueue();
      }
    };

    void refreshStatus();
    window.addEventListener('online', refreshStatus);
    window.addEventListener('offline', refreshStatus);
    window.addEventListener('civicpulse:queue-changed', refreshStatus);
    return () => {
      window.removeEventListener('online', refreshStatus);
      window.removeEventListener('offline', refreshStatus);
      window.removeEventListener('civicpulse:queue-changed', refreshStatus);
    };
  }, []);

  if (!offline && queuedCount === 0 && !syncing) return null;

  return (
    <div className="vg-panel-strong fixed bottom-24 left-4 z-50 flex items-center gap-2.5 px-4 py-2.5 text-xs text-white md:bottom-6">
      {syncing ? (
        <>
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#64d2ff]" />
          <span>Syncing {queuedCount} queued offline report(s)…</span>
        </>
      ) : offline ? (
        <>
          <CloudOff className="h-3.5 w-3.5 text-[#ff9f0a]" />
          <span>Offline mode · {queuedCount} report(s) queued with photos</span>
        </>
      ) : (
        <span>{queuedCount} offline report(s) pending sync</span>
      )}
    </div>
  );
}
