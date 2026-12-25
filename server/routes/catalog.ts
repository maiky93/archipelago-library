import express, { NextFunction, Request, Response, Router } from 'express';
import { MAX_BATCH_SIZE } from '../config.ts';
import { CooldownError, getCatalog, saveSnapshot } from '../catalog/service.ts';
import { resolveMetadata } from '../metadata/index.ts';
import { isIgdbConfigured } from '../metadata/igdb.ts';
import type { GameMetadata } from '../../src/types.ts';

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

/** Express 4 does not catch rejected promises; forward them to the error handler. */
const wrap =
  (fn: AsyncHandler) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };

export function catalogRouter(): Router {
  const router = express.Router();

  router.get(
    '/catalog',
    wrap(async (req, res) => {
      try {
        const data = await getCatalog(req.query.refresh === 'true');
        res.json(data);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to reach Google Sheets.';
        res.status(502).json({ error: message });
      }
    })
  );

  router.post(
    '/catalog/snapshot',
    wrap(async (req, res) => {
      const labelRaw = (req.body as { label?: unknown })?.label;
      const label =
        typeof labelRaw === 'string' && labelRaw.trim()
          ? labelRaw.trim().slice(0, 80)
          : `Snapshot ${new Date().toISOString().slice(0, 10)}`;

      try {
        res.json(await saveSnapshot(label));
      } catch (err) {
        if (err instanceof CooldownError) {
          res.setHeader('Retry-After', String(err.retryAfterSeconds));
          res.status(429).json({ error: err.message });
          return;
        }
        const message = err instanceof Error ? err.message : 'Could not save snapshot.';
        res.status(502).json({ error: message });
      }
    })
  );

  return router;
}

export function metadataRouter(): Router {
  const router = express.Router();

  router.post(
    '/metadata',
    wrap(async (req, res) => {
      const body = req.body as { items?: unknown };
      if (!body || !Array.isArray(body.items)) {
        res.status(400).json({ error: 'Expected items array.' });
        return;
      }

      const sanitized = body.items
        .slice(0, MAX_BATCH_SIZE)
        .filter(
          (entry): entry is { id: string; title: string } =>
            Boolean(entry) &&
            typeof entry === 'object' &&
            typeof (entry as { id?: unknown }).id === 'string' &&
            typeof (entry as { title?: unknown }).title === 'string'
        )
        .map((entry) => ({
          id: entry.id.trim().slice(0, 120),
          title: entry.title.trim().slice(0, 160),
        }))
        .filter((entry) => entry.id.length > 0 && entry.title.length > 0);

      const results: Record<string, GameMetadata> = {};
      const settled = await Promise.all(sanitized.map((item) => resolveMetadata(item.id, item.title)));
      for (const meta of settled) {
        results[meta.id] = meta;
      }

      res.json({ results, igdbConfigured: isIgdbConfigured() });
    })
  );

  return router;
}
