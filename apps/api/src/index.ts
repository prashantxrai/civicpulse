import fs from 'node:fs/promises';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { getDb } from './db/index.js';
import { seedDatabaseIfEmpty } from './db/seed.js';
import authRoutes from './routes/auth.js';
import gisRoutes from './routes/gis.js';
import notificationRoutes from './routes/notifications.js';
import reportRoutes from './routes/reports.js';
import { checkAiHealth } from './services/aiClient.js';

// Initialize SQLite database & seed default Indian municipal wards/reports if empty
getDb();
seedDatabaseIfEmpty(false);

// Hydrate real 64-dim image embeddings from the Python AI service for seeded reports
async function hydrateSeedEmbeddings() {
  try {
    const health = await checkAiHealth();
    if (!health.reachable) return;
    const db = getDb();
    const rows = db
      .prepare('SELECT id, image_url FROM reports WHERE image_url IS NOT NULL')
      .all() as Array<{ id: string; image_url: string }>;
    const cache = new Map<string, string>();
    const update = db.prepare('UPDATE reports SET embedding_json = ? WHERE id = ?');

    for (const r of rows) {
      if (cache.has(r.image_url)) {
        update.run(cache.get(r.image_url)!, r.id);
        continue;
      }
      const rel = r.image_url.replace(/^\/uploads\//, '');
      const fullPath = path.join(config.uploadsDir, rel);
      const buf = await fs.readFile(fullPath).catch(() => null);
      if (!buf) continue;
      const form = new FormData();
      form.append('image', new Blob([buf], { type: 'image/png' }), 'seed.png');
      const res = await fetch(`${config.aiServiceUrl}/embed`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = (await res.json()) as { embedding: number[] };
        const serialized = JSON.stringify(data.embedding);
        cache.set(r.image_url, serialized);
        update.run(serialized, r.id);
      }
    }
    console.log(`🧠 Hydrated real 64-dim image embeddings for ${rows.length} reports.`);
  } catch {
    // non-fatal
  }
}

const app = express();

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(config.uploadsDir));

app.get('/api/health', async (_req, res) => {
  const ai = await checkAiHealth();
  res.json({
    status: 'ok',
    service: 'civicpulse-api',
    database: 'sqlite-wal (postgis-schema-ready)',
    ai_engine: ai,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/gis', gisRoutes);
app.use('/api/notifications', notificationRoutes);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[CivicPulse API Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(config.port, () => {
  console.log(`🚀 CivicPulse API listening on http://localhost:${config.port}`);
  setTimeout(hydrateSeedEmbeddings, 800);
});
