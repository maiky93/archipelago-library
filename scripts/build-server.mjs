// Bundles the Express server (server/index.ts) into a single ESM file for production.
// npm packages stay external and are installed with `npm ci --omit=dev`.
import { build } from 'esbuild';
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

await build({
  entryPoints: ['server/index.ts'],
  outfile: 'dist-server/server.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  sourcemap: true,
  logLevel: 'info',
  define: {
    // The bundled server always runs in production mode (serves dist/, no Vite).
    'process.env.NODE_ENV': '"production"',
  },
  banner: {
    js: `// Archipelago Library server v${pkg.version} (generated, do not edit)`,
  },
});
