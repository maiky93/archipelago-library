import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { APP_VERSION, IS_PROD, STATIC_DIR, TRUST_PROXY } from './config.ts';
import { loadHistory } from './catalog/history.ts';
import { isIgdbConfigured } from './metadata/igdb.ts';
import { catalogRouter, metadataRouter } from './routes/catalog.ts';

function parseTrustProxy(value: string): boolean | number | string {
  if (value === 'true') return true;
  if (value === 'false') return false;
  const asNumber = Number(value);
  return Number.isInteger(asNumber) && value.trim() !== '' ? asNumber : value;
}

export async function createApp(): Promise<express.Express> {
  const app = express();
  app.disable('x-powered-by');
  // Behind Cloudflare Tunnel / reverse proxies: use X-Forwarded-* from trusted hops
  app.set('trust proxy', parseTrustProxy(TRUST_PROXY));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const history = loadHistory();
    res.json({
      ok: true,
      version: APP_VERSION,
      igdbConfigured: isIgdbConfigured(),
      hasSnapshot: Boolean(history),
      baselineDate: history?.baselineDate || null,
    });
  });

  app.use('/api', catalogRouter());
  app.use('/api', metadataRouter());

  // Unknown API routes should be JSON 404s, not the SPA shell
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(STATIC_DIR)) {
    // Hashed build assets can be cached forever; index.html must always revalidate
    app.use(
      '/assets',
      express.static(path.join(STATIC_DIR, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false })
    );
    app.use(express.static(STATIC_DIR, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(STATIC_DIR, 'index.html'));
    });
  } else {
    console.warn(`[server] Static directory not found: ${STATIC_DIR}. Did you run "npm run build"?`);
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[server] Unhandled error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return app;
}
