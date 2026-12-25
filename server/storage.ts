import fs from 'fs';
import path from 'path';
import { DATA_DIR } from './config.ts';

/** Resolve a file inside DATA_DIR, refusing anything that escapes it. */
export function resolveDataFile(filename: string): string {
  const safeBase = path.basename(filename);
  const resolved = path.resolve(DATA_DIR, safeBase);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid data file path.');
  }
  return resolved;
}

export function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readJsonFile<T>(file: string): T | null {
  try {
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

/**
 * Write JSON atomically (temp file + rename) so a crash or container stop in the
 * middle of a write never leaves a truncated/corrupt data file behind.
 */
export function writeJsonFileAtomic(file: string, value: unknown): void {
  ensureDataDir();
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value), 'utf8');
  fs.renameSync(tmp, file);
}
