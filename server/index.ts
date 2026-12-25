import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { APP_VERSION, DATA_DIR, IS_PROD, PORT } from './config.ts';
import { ensureDataDir } from './storage.ts';
import { createApp } from './app.ts';
import { flushMetadataCache, loadMetadataCache } from './metadata/index.ts';

/**
 * When the container starts as root (the default so bind-mounted CasaOS folders are
 * writable), make the data dir owned by PUID:PGID and then drop to that user. This
 * avoids "EACCES" errors on host folders created by root, without running the app
 * itself as root.
 */
function dropPrivileges(): void {
  if (typeof process.getuid !== 'function' || process.getuid() !== 0) return;

  const uid = Number(process.env.PUID ?? 1000);
  const gid = Number(process.env.PGID ?? 1000);
  if (!Number.isInteger(uid) || !Number.isInteger(gid) || uid === 0) {
    console.warn('[server] Running as root (PUID=0). This is not recommended.');
    return;
  }

  ensureDataDir();
  const chownTree = (target: string) => {
    const stat = fs.lstatSync(target);
    if (stat.uid !== uid || stat.gid !== gid) fs.lchownSync(target, uid, gid);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(target)) chownTree(path.join(target, entry));
    }
  };
  try {
    chownTree(DATA_DIR);
  } catch (err) {
    console.warn(`[server] Could not chown ${DATA_DIR}:`, err);
  }

  process.setgroups?.([gid]);
  process.setgid!(gid);
  process.setuid!(uid);
  console.log(`[server] Dropped privileges to uid=${uid} gid=${gid}`);
}

async function main(): Promise<void> {
  dropPrivileges();
  try {
    ensureDataDir();
  } catch (err) {
    console.warn(`[server] Data directory ${DATA_DIR} is not writable:`, err);
  }
  loadMetadataCache();

  const app = await createApp();
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Archipelago Library ${APP_VERSION} (${IS_PROD ? 'production' : 'development'}) on http://localhost:${PORT}`
    );
    console.log(`[server] Data directory: ${DATA_DIR}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[server] ${signal} received, shutting down...`);
    flushMetadataCache();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
