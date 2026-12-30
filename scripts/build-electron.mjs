import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return {};
  const raw = fs.readFileSync(envPath, 'utf-8');
  const parsed = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    parsed[key] = val;
  }
  return parsed;
}

const dotEnv = loadDotEnv(path.join(rootDir, '.env'));
const clientId =
  process.env.VITE_GOOGLE_OAUTH_CLIENT_ID ?? dotEnv.VITE_GOOGLE_OAUTH_CLIENT_ID ?? '';
const clientSecret =
  process.env.VITE_GOOGLE_OAUTH_CLIENT_SECRET ?? dotEnv.VITE_GOOGLE_OAUTH_CLIENT_SECRET ?? '';

const outDir = path.join(rootDir, 'dist-electron');
fs.mkdirSync(outDir, { recursive: true });

const sharedOptions = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron'],
  sourcemap: false,
  logLevel: 'info',
  define: {
    '__BUILD_GOOGLE_CLIENT_ID__': JSON.stringify(clientId),
    '__BUILD_GOOGLE_CLIENT_SECRET__': JSON.stringify(clientSecret),
  },
};

await Promise.all([
  build({
    ...sharedOptions,
    entryPoints: [path.join(rootDir, 'electron/main.ts')],
    outfile: path.join(outDir, 'main.cjs'),
  }),
  build({
    ...sharedOptions,
    entryPoints: [path.join(rootDir, 'electron/preload.ts')],
    outfile: path.join(outDir, 'preload.cjs'),
  }),
]);

console.log('Built dist-electron/main.cjs and dist-electron/preload.cjs successfully.');
