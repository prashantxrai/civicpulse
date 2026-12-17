import crypto from 'node:crypto';
import type { Response } from 'express';
import { config } from '../config.js';
import { getDb } from '../db/index.js';

interface SseClient {
  id: string;
  userId?: string;
  res: Response;
}

const clients = new Map<string, SseClient>();

export function registerSseClient(res: Response, userId?: string): string {
  const id = crypto.randomUUID();
  clients.set(id, { id, userId, res });
  return id;
}

export function removeSseClient(id: string): void {
  clients.delete(id);
}

export function broadcastEvent(event: string, data: unknown, targetUserId?: string): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of clients.values()) {
    if (targetUserId && client.userId && client.userId !== targetUserId) continue;
    try {
      client.res.write(payload);
    } catch {
      clients.delete(client.id);
    }
  }
}

export async function createNotification(params: {
  userId: string;
  reportId?: string | null;
  title: string;
  body: string;
}): Promise<void> {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO notifications (id, user_id, report_id, title, body, channel, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, 'in_app', 0, ?)`
  ).run(id, params.userId, params.reportId ?? null, params.title, params.body, now);

  broadcastEvent(
    'notification',
    {
      id,
      user_id: params.userId,
      report_id: params.reportId ?? null,
      title: params.title,
      body: params.body,
      is_read: false,
      created_at: now,
    },
    params.userId
  );

  // Optional Firebase Cloud Messaging push dispatch when FCM_SERVER_KEY is configured
  if (config.fcmServerKey) {
    const userRow = db
      .prepare('SELECT fcm_token FROM users WHERE id = ?')
      .get(params.userId) as { fcm_token?: string } | undefined;
    if (userRow?.fcm_token) {
      fetch('https://fcm.googleapis.com/fcm/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `key=${config.fcmServerKey}`,
        },
        body: JSON.stringify({
          to: userRow.fcm_token,
          notification: { title: params.title, body: params.body },
          data: { report_id: params.reportId ?? '' },
        }),
      }).catch(() => {});
    }
  }
}
